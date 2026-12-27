import type { Executor } from "./client";

export const userSettings = (sql: Executor) => ({
  // Undefined if the user never changed a setting.
  find: async (userId: string) => {
    const res = await sql.query<{ show_counts: boolean }>(
      "SELECT show_counts FROM user_settings WHERE user_id = $1",
      [userId]
    );
    return res.rows[0] as { show_counts: boolean } | undefined;
  },

  setShowCounts: async (userId: string, show: boolean) => {
    await sql.query(
      `INSERT INTO user_settings (user_id, show_counts) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET show_counts = excluded.show_counts`,
      [userId, show]
    );
  },
});
