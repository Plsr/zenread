import type { Executor } from "./client";

type Settings = { showCounts: boolean; unreadOnly: boolean; shortcuts: boolean };

const COLUMNS = {
  showCounts: "show_counts",
  unreadOnly: "unread_only",
  shortcuts: "shortcuts",
};

export const userSettings = (sql: Executor) => ({
  // Undefined if the user never changed a setting.
  find: async (userId: string) => {
    const res = await sql.query<Settings>(
      `SELECT show_counts AS "showCounts", unread_only AS "unreadOnly", shortcuts
       FROM user_settings WHERE user_id = $1`,
      [userId]
    );
    return res.rows[0] as Settings | undefined;
  },

  set: async (userId: string, setting: keyof Settings, value: boolean) => {
    const column = COLUMNS[setting];
    await sql.query(
      `INSERT INTO user_settings (user_id, ${column}) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET ${column} = excluded.${column}`,
      [userId, value]
    );
  },
});
