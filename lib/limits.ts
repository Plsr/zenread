import { headers } from "next/headers";
import { pool } from "./db";
import { visitorFrom } from "./visitor";

export const HOUR = 60 * 60;
export const DAY = 24 * HOUR;

export const getVisitor = async () =>
  visitorFrom((await headers()).get("x-forwarded-for"));

// Uses up one of max attempts per window, false if none is left. A single
// statement, so parallel requests cannot get more than max.
// ponytail: fixed windows, so up to twice max around a window's end.
export const claim = async (key: string, max: number, seconds: number) => {
  if (max < 1) return false;

  const res = await pool.query(
    `INSERT INTO rate_limits AS r (key, count, resets_at)
     VALUES ($1, 1, now() + make_interval(secs => $3))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN r.resets_at <= now() THEN 1 ELSE r.count + 1 END,
       resets_at = CASE WHEN r.resets_at <= now() THEN excluded.resets_at ELSE r.resets_at END
     WHERE r.resets_at <= now() OR r.count < $2`,
    [key, max, seconds]
  );
  return !!res.rowCount;
};

// Gives back one claimed attempt.
export const release = async (key: string) => {
  await pool.query(
    "UPDATE rate_limits SET count = count - 1 WHERE key = $1 AND count > 0",
    [key]
  );
};

// Whether claim would succeed, without using anything up.
export const isAvailable = async (key: string, max: number) => {
  if (max < 1) return false;

  const res = await pool.query(
    "SELECT 1 FROM rate_limits WHERE key = $1 AND count >= $2 AND resets_at > now()",
    [key, max]
  );
  return !res.rowCount;
};
