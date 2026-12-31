import { createTransport } from "nodemailer";
import { signInEmail } from "@/lib/signInEmail";

export const sendOtpEmail = async (email: string, otp: string) => {
  await createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    ...signInEmail(otp),
  });
};
