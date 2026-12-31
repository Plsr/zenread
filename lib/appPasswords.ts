import { createHash, randomBytes } from "node:crypto";

// Without letters and digits that look alike: people type this on a phone.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz023456789";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export const createPassword = () => {
  const letters = Array.from(randomBytes(20), (byte) => ALPHABET[byte % 32]);
  return letters.join("").replace(/.{4}(?=.)/g, "$&-");
};

// Apps exchange the password for this token and may keep only the token, so it
// must not change.
export const tokenFrom = (password: string) =>
  sha256(`token:${password.toLowerCase().replace(/[^a-z0-9]/g, "")}`);

// Only this is stored, and a plain hash is enough: nobody can try out 100
// random bits.
export const hashToken = (token: string) => sha256(token);
