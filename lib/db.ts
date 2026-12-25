import { Pool, type PoolClient } from "pg";

// Connects on first query, so importing this needs no env (next build).
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// Without a listener, a dropped idle connection (database restart) is fatal.
pool.on("error", (error) => console.error("Postgres pool error", error));

// Above this size no new articles are stored, so that feeds cannot fill the
// disk: a full one stops Postgres for everyone. Deleting articles frees space
// for new ones, but rarely makes the files smaller; see the README.
export const isDatabaseFull = async (db: Pool | PoolClient = pool) => {
  const setting = process.env.MAX_DATABASE_MB ?? "";
  const max = (/^\d{1,9}$/.test(setting) ? Number(setting) : 5000) * 1_000_000;
  const res = await db.query<{ full: boolean }>(
    "SELECT pg_database_size(current_database()) > $1::bigint AS full",
    [max]
  );
  return res.rows[0].full;
};
