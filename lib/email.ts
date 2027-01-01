import { UserError } from "./errors.ts";

// One plain address only: nodemailer would mail every entry of a list, and reads
// "a(1)@x.com" as a@x.com, which would get around the limit on sign-in codes.
const ADDRESS = /^[^\s@,;:<>()[\]\\"]+@[^\s@,;:<>()[\]\\"]+\.[^\s@,;:<>()[\]\\"]+$/;

// In lower case, so that the same address is never stored twice
export const parseEmail = (text: string) => {
  // 254 characters are the most that mail servers accept.
  if (text.length > 254 || !ADDRESS.test(text)) throw new UserError("Invalid email address");
  return text.toLowerCase();
};
