import "server-only";
import { createTransport } from "nodemailer";

export const sendEmail = async (
  to: string,
  email: { subject: string; text: string; html: string }
) => {
  await createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.EMAIL_FROM,
    to,
    ...email,
  });
};
