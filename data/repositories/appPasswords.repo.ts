import { db, transaction } from "@/lib/db";
import { createPassword, hashToken, tokenFrom } from "@/lib/util/appPasswords";

const MAX_PASSWORDS = 20;

export const listAppPasswords = (userId: string) => db.appPasswords.list(userId);

// Returns the password, which is never readable again, or nothing if the user
// has too many.
export const addAppPassword = async (userId: string, name: string) => {
  const password = createPassword();
  const hash = hashToken(tokenFrom(password));
  return transaction(async (tx) => {
    await tx.users.lock(userId);
    if (await tx.appPasswords.insert(userId, name, hash, MAX_PASSWORDS)) return password;
  });
};

// Ends the password and with it every token, since the row is what both need.
export const removeAppPassword = (userId: string, id: number) =>
  db.appPasswords.remove(userId, id);

// The user a token belongs to. Pass the email too when signing in.
export const findTokenUser = (token: string, email?: string) =>
  db.appPasswords.findUser(hashToken(token), email);
