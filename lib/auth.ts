import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { headers } from "next/headers";
import { createTransport } from "nodemailer";
import { cache } from "react";
import { pool } from "./db";

export const sendOtpEmail = async (email: string, otp: string) => {
  await createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: "Your zenread sign-in code",
    text: `Your sign-in code is ${otp}. It expires in 5 minutes.\n\nIf you did not ask for it, you can ignore this email.`,
  });
};

export const auth = betterAuth({
  database: pool,
  session: { expiresIn: 60 * 60 * 24 * 30 },
  plugins: [
    emailOTP({
      sendVerificationOTP: ({ email, otp }) => sendOtpEmail(email, otp),
    }),
    // Must stay last: lets Server Actions set the session cookie.
    nextCookies(),
  ],
});

export const getUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user;
});

export const getUserId = async () => (await getUser())?.id;
