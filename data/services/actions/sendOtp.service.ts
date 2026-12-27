import {
  claimOtpCooldown,
  createOtp,
  removeOtpCooldown,
} from "@/data/repositories/auth.repo";
import { sendOtpEmail } from "@/data/repositories/mail.repo";
import type { Result } from "@/lib/types";

// better-auth's rate limiter does not see these calls, hence the cooldown here.
export const sendOtp = async (
  email: string
): Promise<
  Result<{ address: string }, "invalid-address" | "not-allowed" | "too-soon" | "failed">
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
    // At most one a minute
    if (!(await claimOtpCooldown(address))) return { error: "too-soon" };

    // Created and sent separately: sendVerificationOTP swallows SMTP errors.
    const otp = await createOtp(address);

    try {
      await sendOtpEmail(address, otp);
    } catch (error) {
      await removeOtpCooldown(address);
      throw error;
    }
  } catch (error) {
    console.error("Failed to send OTP", error);
    return { error: "failed" };
  }

  return { data: { address } };
};
