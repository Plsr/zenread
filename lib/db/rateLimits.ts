import type { Executor } from "./client";

export const rateLimits = (sql: Executor) => ({
  // Uses up one of max attempts per window, false if none is left. A single
  // statement, so parallel requests cannot get more than max.
  // ponytail: fixed windows, so up to twice max around a window's end.
  claim: async (key: string, max: number, seconds: number) => {
    const res = await sql.query(
      `INSERT INTO rate_limits AS r (key, count, resets_at)
       VALUES ($1, 1, now() + make_interval(secs => $3))
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN r.resets_at <= now() THEN 1 ELSE r.count + 1 END,
         resets_at = CASE WHEN r.resets_at <= now() THEN excluded.resets_at ELSE r.resets_at END
       WHERE r.resets_at <= now() OR r.count < $2`,
      [key, max, seconds]
    );
    return Boolean(res.rowCount);
  },

  release: async (key: string) => {
    await sql.query(
      "UPDATE rate_limits SET count = count - 1 WHERE key = $1 AND count > 0",
      [key]
    );
  },

  isAvailable: async (key: string, max: number) => {
    const res = await sql.query(
      "SELECT 1 FROM rate_limits WHERE key = $1 AND count >= $2 AND resets_at > now()",
      [key, max]
    );
    return !res.rowCount;
  },

  removeExpired: async () => {
    await sql.query("DELETE FROM rate_limits WHERE resets_at <= now()");
  },
});
