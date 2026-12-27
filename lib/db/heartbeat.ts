import type { Executor } from "./client";

export const heartbeat = (sql: Executor) => ({
  beat: async () => {
    await sql.query(
      `INSERT INTO heartbeat DEFAULT VALUES
       ON CONFLICT (id) DO UPDATE SET beat_at = now()`
    );
  },
});
