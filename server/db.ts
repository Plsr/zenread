import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { BusyError } from "@/lib/errors";

// Connects on first query, so importing this needs no env (next build).
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// Without a listener, a dropped idle connection (database restart) is fatal.
pool.on("error", (error) => console.error("Postgres pool error", error));

// A piece of SQL to put into a query. Only fragment`...` makes one, so that text
// from users can never become SQL.
export class Fragment {
  constructor(
    readonly text: readonly string[],
    readonly values: readonly unknown[]
  ) {}
}

export const fragment = (text: TemplateStringsArray, ...values: unknown[]) =>
  new Fragment(text, values);

export const when = (condition: boolean, part: Fragment) =>
  condition ? part : fragment``;

const compile = ({ text, values }: Fragment, params: unknown[]): string =>
  text
    .map((part, i) => {
      if (i === values.length) return part;
      const value = values[i];
      return part + (value instanceof Fragment ? compile(value, params) : `$${params.push(value)}`);
    })
    .join("");

// Runs a query and returns its rows: sql<Row>`SELECT ... WHERE id = ${id}`. Every
// value becomes a parameter.
export type Sql = <Row extends QueryResultRow>(
  text: TemplateStringsArray,
  ...values: unknown[]
) => Promise<Row[]>;

const createSql =
  (client: Pool | PoolClient): Sql =>
  async <Row extends QueryResultRow>(text: TemplateStringsArray, ...values: unknown[]) => {
    const params: unknown[] = [];
    const query = compile(new Fragment(text, values), params);
    return (await client.query<Row>(query, params)).rows;
  };

export const sql = createSql(pool);

// Name the parameter `sql` too, so that nothing inside uses another connection.
// Lock order: channels, then feeds, then users, then items.
export const transaction = async <T>(run: (sql: Sql) => Promise<T>) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(createSql(client));
    await client.query("COMMIT");
    client.release();
    return result;
  } catch (error) {
    client.release(true); // closes the connection, which also rolls back
    throw error;
  }
};

// The SQLSTATE of an error from Postgres
export const codeOf = (error: unknown) =>
  error instanceof Error && "code" in error ? String(error.code) : "";

// For queries that can take seconds, since every page needs one of the 10
// database connections: few run at once, one per user, each for 3 seconds at
// most. The others wait, without a connection, for `wait` milliseconds.
// ponytail: counted per process; use database locks with several app servers.
export const limiter = (limits: {
  running: number;
  wait: number;
  busy: string; // the user's own query is still running
  crowded: string; // those of others are
  slow: string;
}) => {
  const running = new Set<string>();

  return async <T>(userId: string, run: (sql: Sql) => Promise<T>) => {
    const end = Date.now() + limits.wait;
    while (running.has(userId) || running.size >= limits.running) {
      if (Date.now() > end) {
        throw new BusyError(running.has(userId) ? limits.busy : limits.crowded);
      }
      await setTimeout(50);
    }
    running.add(userId);
    try {
      return await transaction(async (sql) => {
        await sql`SET LOCAL statement_timeout = '3s'`;
        return run(sql);
      });
    } catch (error) {
      if (codeOf(error) === "57014") throw new BusyError(limits.slow); // query canceled
      throw error;
    } finally {
      running.delete(userId);
    }
  };
};

export const HOUR = 60 * 60; // seconds
export const DAY = 24 * HOUR;

// Uses up one of max attempts per window, false if none is left. A single
// statement, so parallel requests cannot get more than max.
// ponytail: fixed windows, so up to twice max around a window's end.
export const claim = async (key: string, max: number, seconds: number) => {
  const claimed = await sql`
    INSERT INTO rate_limits AS r (key, count, resets_at)
    VALUES (${key}, 1, now() + make_interval(secs => ${seconds}))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN r.resets_at <= now() THEN 1 ELSE r.count + 1 END,
      resets_at = CASE WHEN r.resets_at <= now() THEN excluded.resets_at ELSE r.resets_at END
    WHERE r.resets_at <= now() OR r.count < ${max}
    RETURNING 1`;
  return claimed.length > 0;
};

// For queries that always return a row
export const only = <Row>([row]: Row[]): Row => {
  if (row === undefined) throw new Error("The query returned no row");
  return row;
};

// Until the transaction ends, so that parallel requests cannot exceed a limit.
export const lockUser = (sql: Sql, userId: string) =>
  sql`SELECT 1 FROM "user" WHERE id = ${userId} FOR NO KEY UPDATE`;

// Above this size no new articles are stored, so that feeds cannot fill the
// disk: a full one stops Postgres for everyone. Deleting articles frees space
// for new ones, but rarely makes the files smaller; see the README.
export const isDatabaseFull = async (sql: Sql) => {
  const setting = process.env.MAX_DATABASE_MB ?? "";
  const max = (/^\d{1,9}$/.test(setting) ? Number(setting) : 5000) * 1_000_000;
  const { full } = only(
    await sql<{ full: boolean }>`
      SELECT pg_database_size(current_database()) > ${max}::bigint AS full`
  );
  return full;
};

export const applySchema = async () => {
  await pool.query(await readFile(join(process.cwd(), "server/schema.sql"), "utf8"));
};
