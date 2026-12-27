import type { Executor } from "./client";

export const appPasswords = (sql: Executor) => ({
  list: async (userId: string) => {
    const res = await sql.query<{ id: number; name: string }>(
      "SELECT id, name FROM app_passwords WHERE user_id = $1 ORDER BY id",
      [userId]
    );
    return res.rows;
  },

  // Returns false if the user already has the maximum. Lock the user first, so
  // that parallel requests cannot exceed it.
  insert: async (userId: string, name: string, tokenHash: string, max: number) => {
    const res = await sql.query(
      `INSERT INTO app_passwords (user_id, name, token_hash) SELECT $1, $2, $3
       WHERE (SELECT count(*) FROM app_passwords WHERE user_id = $1) < $4`,
      [userId, name, tokenHash, max]
    );
    return Boolean(res.rowCount);
  },

  remove: async (userId: string, id: number) => {
    await sql.query("DELETE FROM app_passwords WHERE user_id = $1 AND id = $2", [
      userId,
      id,
    ]);
  },

  // The id of the user, who must have the email address if one is given.
  findUser: async (tokenHash: string, email?: string) => {
    const res = await sql.query<{ id: string }>(
      `SELECT "user".id FROM app_passwords JOIN "user" ON "user".id = user_id
       WHERE token_hash = $1 AND ($2::text IS NULL OR lower(email) = lower($2))`,
      [tokenHash, email]
    );
    return res.rows[0]?.id as string | undefined;
  },
});
