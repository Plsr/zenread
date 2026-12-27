import { Pool, type PoolClient } from "pg";

// Connects on first query, so importing this needs no env (next build).
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// Without a listener, a dropped idle connection (database restart) is fatal.
pool.on("error", (error) => console.error("Postgres pool error", error));

// The pool, or one connection of it inside a transaction.
export type Executor = Pick<Pool | PoolClient, "query">;
