import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { authDatabase, db } from "@/lib/db";
import { sendOtpEmail } from "./mail.repo";

const auth = betterAuth({
  database: authDatabase,
  session: { expiresIn: 60 * 60 * 24 * 30 },
  plugins: [
    emailOTP({
      sendVerificationOTP: ({ email, otp }) => sendOtpEmail(email, otp),
    }),
    // Must stay last: lets Server Actions set the session cookie.
    nextCookies(),
  ],
});

export const getSession = (headers: Headers) => auth.api.getSession({ headers });

export const createOtp = (email: string) =>
  auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });

export const signIn = (email: string, otp: string) =>
  auth.api.signInEmailOTP({ body: { email, otp } });

export const signOut = (headers: Headers) => auth.api.signOut({ headers });

// Not derived from better-auth's verification row: that one is deleted after
// too many wrong codes.
export const claimOtpCooldown = (email: string) => db.otpCooldown.claim(email);

export const removeOtpCooldown = (email: string) => db.otpCooldown.remove(email);
