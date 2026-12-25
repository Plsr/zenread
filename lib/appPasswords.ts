import { createHash, randomBytes } from "node:crypto";
import { pool } from "./db.ts";
import { transaction } from "./refresh.ts";

export const MAX_PASSWORDS = 20;

// Without letters and digits that look alike: people type this on a phone.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz023456789";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

// Apps exchange the password for this token and may keep only the token, so it
// must not change. Only its hash is stored, and a plain one is enough: nobody
// can try out 100 random bits.
export const tokenFrom = (password: string) =>
  sha256(`token:${password.toLowerCase().replace(/[^a-z0-9]/g, "")}`);

// Returns the password, which is never readable again, or nothing if the user
// has too many.
export const createAppPassword = async (userId: string, name: string) => {
  const letters = Array.from(randomBytes(20), (byte) => ALPHABET[byte % 32]);
  const password = letters.join("").match(/.{4}/g)!.join("-");
  return transaction(async (client) => {
    // Locked, so that parallel requests cannot exceed the limit.
    await client.query(`SELECT 1 FROM "user" WHERE id = $1 FOR NO KEY UPDATE`, [userId]);
    const res = await client.query(
      `INSERT INTO app_passwords (user_id, name, token_hash) SELECT $1, $2, $3
       WHERE (SELECT count(*) FROM app_passwords WHERE user_id = $1) < $4`,
      [userId, name, sha256(tokenFrom(password)), MAX_PASSWORDS]
    );
    return res.rowCount ? password : undefined;
  });
};

export const getAppPasswords = async (userId: string) => {
  const res = await pool.query<{ id: number; name: string; created_at: Date }>(
    "SELECT id, name, created_at FROM app_passwords WHERE user_id = $1 ORDER BY id",
    [userId]
  );
  return res.rows;
};

// Ends the password and with it every token, since the row is what both need.
export const deleteAppPassword = async (userId: string, id: number) => {
  await pool.query("DELETE FROM app_passwords WHERE user_id = $1 AND id = $2", [userId, id]);
};

// The user a token belongs to. Pass the email too when signing in.
export const getTokenUser = async (token: string, email?: string) => {
  const res = await pool.query<{ id: string }>(
    `SELECT "user".id FROM app_passwords JOIN "user" ON "user".id = user_id
     WHERE token_hash = $1 AND ($2::text IS NULL OR lower(email) = lower($2))`,
    [sha256(token), email]
  );
  return res.rows[0]?.id;
};
