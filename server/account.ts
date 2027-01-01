import "server-only";
import { cache } from "react";
import { createPassword, hashToken, tokenFrom } from "@/lib/appPasswords";
import { UserError } from "@/lib/errors";
import { requireUser, signedIn } from "./auth";
import { fragment, lockUser, sql, transaction } from "./db";

type Settings = { showCounts: boolean; unreadOnly: boolean; shortcuts: boolean };

const COLUMNS = {
  showCounts: fragment`show_counts`,
  unreadOnly: fragment`unread_only`,
  shortcuts: fragment`shortcuts`,
};

export const getSettings = cache(async (userId: string): Promise<Settings> => {
  const [settings] = await sql<Settings>`
    SELECT show_counts AS "showCounts", unread_only AS "unreadOnly", shortcuts
    FROM user_settings WHERE user_id = ${userId}`;
  return settings ?? { showCounts: true, unreadOnly: false, shortcuts: true };
});

export const setSetting = signedIn(async (userId: string, name: keyof Settings, value: boolean) => {
  const column = COLUMNS[name];
  await sql`
    INSERT INTO user_settings (user_id, ${column}) VALUES (${userId}, ${value})
    ON CONFLICT (user_id) DO UPDATE SET ${column} = excluded.${column}`;
});

// For the account page
export const getAccount = async () => {
  const { id, email, role } = await requireUser();
  const [settings, passwords] = await Promise.all([
    getSettings(id),
    sql<{ id: number; name: string }>`
      SELECT id, name FROM app_passwords WHERE user_id = ${id} ORDER BY id`,
  ]);
  return { email, isAdmin: role === "admin", settings, passwords };
};

// Returns the password, which is never readable again.
export const addAppPassword = signedIn(async (userId: string, name: string) => {
  if (!name) throw new UserError("Enter a name");
  if (name.length > 100) throw new UserError("Use at most 100 characters");

  const password = createPassword();
  await transaction(async (sql) => {
    await lockUser(sql, userId);
    const added = await sql`
      INSERT INTO app_passwords (user_id, name, token_hash)
      SELECT ${userId}, ${name}, ${hashToken(tokenFrom(password))}
      WHERE (SELECT count(*) FROM app_passwords WHERE user_id = ${userId}) < 20
      RETURNING 1`;
    if (added.length === 0) {
      throw new UserError("You have 20 app passwords. Revoke one first");
    }
  });
  return password;
});

// Ends the password and with it every token, since the row is what both need.
export const removeAppPassword = signedIn((userId: string, id: number) =>
  sql`DELETE FROM app_passwords WHERE user_id = ${userId} AND id = ${id}`
);

// The id of the user a token belongs to. Pass the email too when signing in.
export const findTokenUser = async (token: string, email?: string) => {
  const [user] = await sql<{ id: string }>`
    SELECT "user".id FROM app_passwords JOIN "user" ON "user".id = user_id
    WHERE token_hash = ${hashToken(token)}
      AND (${email}::text IS NULL OR lower(email) = lower(${email}::text))`;
  return user?.id;
};
