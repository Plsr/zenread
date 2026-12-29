import type { Executor } from "./client";

export const heartbeat = (sql: Executor) => ({
  beat: async () => {
    await sql.query(
      `INSERT INTO heartbeat DEFAULT VALUES
       ON CONFLICT (id) DO UPDATE SET beat_at = now()`
    );
  },

  // Whether it beat in the last 5 minutes
  isRecent: async () => {
    const res = await sql.query(
      "SELECT 1 FROM heartbeat WHERE beat_at > now() - interval '5 minutes'"
    );
    return Boolean(res.rowCount);
  },
});
