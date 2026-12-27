import type { Executor } from "./client";

type Folder = { id: number; name: string; collapsed: boolean };

export const folders = (sql: Executor) => ({
  list: async (userId: string) => {
    const res = await sql.query<Folder>(
      `SELECT id, name, collapsed FROM folders WHERE user_id = $1
       ORDER BY lower(name), id`,
      [userId]
    );
    return res.rows;
  },

  rename: async (userId: string, id: number, name: string) => {
    await sql.query("UPDATE folders SET name = $3 WHERE id = $2 AND user_id = $1", [
      userId,
      id,
      name,
    ]);
  },

  setCollapsed: async (userId: string, id: number, collapsed: boolean) => {
    await sql.query(
      "UPDATE folders SET collapsed = $3 WHERE id = $2 AND user_id = $1",
      [userId, id, collapsed]
    );
  },

  remove: async (userId: string, id: number) => {
    await sql.query("DELETE FROM folders WHERE id = $2 AND user_id = $1", [userId, id]);
  },
});
