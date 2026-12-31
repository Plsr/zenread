import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { isAPIError } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createTransport } from "nodemailer";
import { cache } from "react";
import { UserError } from "@/lib/errors";
import { signInEmail } from "@/lib/signInEmail";
import { pool, sql } from "./db";

// The address a code was sent to, until it is used
export const EMAIL_COOKIE = "zenread.otp.email";

const sendCodeEmail = async (email: string, otp: string) => {
  await createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    ...signInEmail(otp),
  });
};

const { api: auth } = betterAuth({
  database: pool,
  session: { expiresIn: 60 * 60 * 24 * 30 },
  plugins: [
    emailOTP({ sendVerificationOTP: ({ email, otp }) => sendCodeEmail(email, otp) }),
    // Must stay last: lets Server Actions set the session cookie.
    nextCookies(),
  ],
});

// Once per request, though layouts and their page all ask.
const getUser = cache(
  async () => (await auth.getSession({ headers: await headers() }))?.user
);

export const requireUser = async () => (await getUser()) ?? redirect("/login");

// Makes a function for pages and actions out of one that needs the user's id. They
// cannot get an id themselves (ESLint checks this), so nobody can forget to sign
// them in, or pass the id of someone else.
export const signedIn =
  <Args extends unknown[], T>(run: (userId: string, ...args: Args) => T | Promise<T>) =>
  async (...args: Args) =>
    run((await requireUser()).id, ...args);

// For pages that show something without asking for data
export const isSignedIn = async () => Boolean(await getUser());
export const requireSignIn = signedIn(() => undefined);

// Returns the address the code went to. better-auth's rate limiter does not see
// these calls, hence the cooldown here.
export const sendCode = async (email: string) => {
  const address = email.toLowerCase();

  // One plain address only: nodemailer would mail every entry of a list, and
  // reads "a(1)@x.com" as a@x.com, which would get around the cooldown.
  if (!/^[^\s@,;:<>()[\]\\"]+@[^\s@,;:<>()[\]\\"]+\.[^\s@,;:<>()[\]\\"]+$/.test(address)) {
    throw new UserError("Invalid email address");
  }

  // Unset means anyone may sign up. Checking here is enough: this is the only
  // place a sign-in code is created.
  const allowed = process.env.ALLOWED_EMAILS;
  if (allowed && !allowed.trim().toLowerCase().split(/\s*,\s*/).includes(address)) {
    throw new UserError("This email address is not allowed to sign in");
  }

  const claimed = await sql`
    INSERT INTO otp_cooldown (email) VALUES (${address})
    ON CONFLICT (email) DO UPDATE SET sent_at = now()
    WHERE otp_cooldown.sent_at < now() - interval '60 seconds'
    RETURNING 1`;
  if (claimed.length === 0) {
    throw new UserError("Please wait a minute before requesting another code");
  }

  // Created and sent separately: sendVerificationOTP swallows SMTP errors.
  const otp = await auth.createVerificationOTP({ body: { email: address, type: "sign-in" } });
  try {
    await sendCodeEmail(address, otp);
  } catch (error) {
    await sql`DELETE FROM otp_cooldown WHERE email = ${address}`;
    throw error;
  }
  return address;
};

// Creates the user if new.
export const signIn = async (email: string, otp: string) => {
  try {
    await auth.signInEmailOTP({ body: { email, otp } });
  } catch (error) {
    if (!isAPIError(error)) throw error; // the database, not the code
    throw new UserError("That code didn’t work. Check it or request a new one.");
  }
};

export const endSession = async () => {
  await auth.signOut({ headers: await headers() });
};
