import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { isAPIError } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { parseEmail } from "@/lib/email";
import { signInEmail } from "@/lib/emails";
import { UserError } from "@/lib/errors";
import { pool, sql } from "./db";
import { sendEmail } from "./email";

// The address a code was sent to, until it is used
export const EMAIL_COOKIE = "zenread.otp.email";

const { api: auth } = betterAuth({
  database: pool,
  session: { expiresIn: 60 * 60 * 24 * 30 },
  // input: false, so that nobody can choose their own role
  user: {
    additionalFields: {
      role: { type: ["user", "admin"], defaultValue: "user", input: false },
    },
  },
  plugins: [
    emailOTP({ sendVerificationOTP: ({ email, otp }) => sendEmail(email, signInEmail(otp)) }),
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

// The same for the back office. To everyone else it does not exist.
export const adminOnly =
  <Args extends unknown[], T>(run: (...args: Args) => T | Promise<T>) =>
  async (...args: Args) => {
    if ((await requireUser()).role !== "admin") notFound();
    return run(...args);
  };

// For pages that show something without asking for data
export const isSignedIn = async () => Boolean(await getUser());
export const requireSignIn = signedIn(() => undefined);

// ALLOWED_EMAILS, and those an admin let in. Unset means anyone may sign up.
const checkAllowed = async (address: string) => {
  const allowed = process.env.ALLOWED_EMAILS;
  if (!allowed || allowed.trim().toLowerCase().split(/\s*,\s*/).includes(address)) return;
  const found = await sql`SELECT 1 FROM allowed_emails WHERE email = ${address}`;
  if (found.length === 0) {
    throw new UserError("This email address can’t sign in yet. You can join the waitlist below");
  }
};

// Returns the address the code went to. better-auth's rate limiter does not see
// these calls, hence the cooldown here.
export const sendCode = async (email: string) => {
  const address = parseEmail(email);

  await checkAllowed(address);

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
    await sendEmail(address, signInEmail(otp));
  } catch (error) {
    await sql`DELETE FROM otp_cooldown WHERE email = ${address}`;
    throw error;
  }
  return address;
};

// Creates the user if new. Access may have been taken back since the code was sent.
export const signIn = async (email: string, otp: string) => {
  await checkAllowed(parseEmail(email));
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
