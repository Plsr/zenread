import type { Executor } from "./client";

// better-auth owns this table and does the rest.
export const users = (sql: Executor) => ({
  // Until the transaction ends
  lock: async (id: string) => {
    await sql.query(`SELECT 1 FROM "user" WHERE id = $1 FOR NO KEY UPDATE`, [id]);
  },
});
