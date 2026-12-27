import type { Executor } from "./client";

// better-auth owns these tables and does the rest.
export const users = (sql: Executor) => ({
  exists: async (email: string) => {
    const user = await sql.query('SELECT 1 FROM "user" WHERE email = $1', [email]);
    return Boolean(user.rowCount);
  },

  // Until the transaction ends
  lock: async (id: string) => {
    await sql.query(`SELECT 1 FROM "user" WHERE id = $1 FOR NO KEY UPDATE`, [id]);
  },

  // One statement, so all or nothing. Everything that references the user is
  // deleted with it; the other tables only know the email address or the id.
  remove: async (id: string) => {
    await sql.query(
      `WITH gone AS (DELETE FROM "user" WHERE id = $1 RETURNING id, email),
         cooldown AS (DELETE FROM otp_cooldown USING gone WHERE otp_cooldown.email = gone.email),
         codes AS (DELETE FROM verification USING gone WHERE identifier = 'sign-in-otp-' || gone.email)
       DELETE FROM rate_limits USING gone
       WHERE key IN ('code:' || gone.email, 'add:' || gone.id, 'import:' || gone.id,
         'move:' || gone.id, 'more:' || gone.id, 'full:' || gone.id)`,
      [id]
    );
  },

  removeExpiredSessions: async () => {
    await sql.query('DELETE FROM session WHERE "expiresAt" < now()');
    await sql.query('DELETE FROM verification WHERE "expiresAt" < now()');
  },
});
