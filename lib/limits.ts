import { setTimeout } from "node:timers/promises";
import { headers } from "next/headers";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { LoadError } from "./fetchUrl";
import { transaction } from "./refresh";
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

const TIMEOUT = 3_000;

// For queries that can take seconds, since every page needs one of the 10
// database connections: few run at once, one per user, each for 3 seconds at
// most. The others wait, without a connection, for `wait` milliseconds. Throws
// a LoadError with one of the messages if that is not enough.
// ponytail: counted per process; use database locks with several app servers.
export const limiter = (limits: {
  running: number;
  wait: number;
  busy: string; // the user's own query is still running
  crowded: string; // those of others are
  slow: string;
}) => {
  const running = new Set<string>();

  return async <T>(userId: string, run: (client: PoolClient) => Promise<T>) => {
    const end = Date.now() + limits.wait;
    while (running.has(userId) || running.size >= limits.running) {
      if (Date.now() > end) {
        throw new LoadError(running.has(userId) ? limits.busy : limits.crowded);
      }
      await setTimeout(50);
    }
    running.add(userId);
    try {
      return await transaction(async (client) => {
        await client.query(`SET LOCAL statement_timeout = ${TIMEOUT}`);
        return run(client);
      });
    } catch (error) {
      // Postgres: query_canceled, by the timeout
      if ((error as { code?: string }).code !== "57014") throw error;
      throw new LoadError(limits.slow);
    } finally {
      running.delete(userId);
    }
  };
};
