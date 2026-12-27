import { after } from "next/server";
import { getVisitor } from "@/data/context/visitor";
import {
  claimOtpCooldown,
  createOtp,
  removeOtpCooldown,
} from "@/data/repositories/auth.repo";
import { claim, DAY, isAvailable, release } from "@/data/repositories/limits.repo";
import { sendOtpEmail } from "@/data/repositories/mail.repo";
import { hasAccount } from "@/data/repositories/users.repo";
import type { Result } from "@/lib/types";

const send = async (address: string) => {
  try {
    // Created and sent separately: sendVerificationOTP swallows SMTP errors.
    await sendOtpEmail(address, await createOtp(address));
  } catch (error) {
    await removeOtpCooldown(address);
    await release(`code:${address}`);
    throw error;
  }
};

// better-auth's rate limiter does not see these calls, hence the limits here.
export const sendOtp = async (
  email: string
): Promise<
  Result<
    { address: string },
    | "invalid-address"
    | "not-allowed"
    | "too-many-from-visitor"
    | "too-soon"
    | "too-many-for-address"
    | "failed"
  >
> => {
  const address = email.toLowerCase();

  // One plain address only: nodemailer would mail every entry of a list, and
  // reads "a(1)@x.com" as a@x.com, which would get around the cooldown.
  if (!/^[^\s@,;:<>()[\]\\"]+@[^\s@,;:<>()[\]\\"]+\.[^\s@,;:<>()[\]\\"]+$/.test(address)) {
    return { error: "invalid-address" };
  }

  // Unset means anyone may sign up. Checking here is enough: this is the only
  // place a sign-in code is created.
  const allowed = process.env.ALLOWED_EMAILS;
  if (allowed && !allowed.toLowerCase().split(",").map((a) => a.trim()).includes(address)) {
    return { error: "not-allowed" };
  }

  try {
    // Before the cooldown, or a blocked visitor could keep renewing that for
    // someone else's address.
    const visitorKey = `codes:${await getVisitor()}`;
    if (!(await claim(visitorKey, 10, DAY))) return { error: "too-many-from-visitor" };

    // At most one a minute
    if (!(await claimOtpCooldown(address))) {
      await release(visitorKey); // no code was sent
      return { error: "too-soon" };
    }

    if (!(await claim(`code:${address}`, 20, DAY))) return { error: "too-many-for-address" };

    // Only addresses without an account share a daily allowance, so using it up
    // locks nobody out. The answer must not tell the two kinds apart, not even
    // by its timing: once the allowance is gone, existing users are mailed after
    // the response and new ones not at all. /verify-otp mentions the limit.
    const setting = process.env.SIGN_UP_CODES_PER_DAY ?? "";
    const dailySignUps = /^\d{1,9}$/.test(setting) ? Number(setting) : 100;
    const isUser = await hasAccount(address);
    const signUpsOpen = isUser
      ? await isAvailable("sign-ups", dailySignUps)
      : await claim("sign-ups", dailySignUps, DAY);

    if (signUpsOpen) {
      try {
        await send(address);
      } catch (error) {
        // An outage of the mail server must not use up everyone's allowance.
        // The visitor's own stays used, which limits sending to bad addresses.
        if (!isUser) await release("sign-ups");
        throw error;
      }
    } else if (isUser) {
      after(() =>
        send(address).catch((error) => console.error("Failed to send OTP", error))
      );
    }
  } catch (error) {
    console.error("Failed to send OTP", error);
    return { error: "failed" };
  }

  return { data: { address } };
};
