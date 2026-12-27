import { createTransport } from "nodemailer";

export const sendOtpEmail = async (email: string, otp: string) => {
  await createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: "Your zenread sign-in code",
    text: `Your sign-in code is ${otp}. It expires in 5 minutes.\n\nIf you did not ask for it, you can ignore this email.`,
  });
};
