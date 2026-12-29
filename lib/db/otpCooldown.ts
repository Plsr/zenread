import type { Executor } from "./client";

export const otpCooldown = (sql: Executor) => ({
  // Returns false if the address had a code in the last minute. A single
  // statement, so parallel sends lose.
  claim: async (email: string) => {
    const claimed = await sql.query(
      `INSERT INTO otp_cooldown (email) VALUES ($1)
       ON CONFLICT (email) DO UPDATE SET sent_at = now()
       WHERE otp_cooldown.sent_at < now() - interval '60 seconds'`,
      [email]
    );
    return Boolean(claimed.rowCount);
  },

  removeExpired: async () => {
    await sql.query("DELETE FROM otp_cooldown WHERE sent_at < now() - interval '60 seconds'");
  },

  remove: async (email: string) => {
    await sql.query("DELETE FROM otp_cooldown WHERE email = $1", [email]);
  },
});
