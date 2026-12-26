import { unstable_cache, updateTag } from "next/cache";
import { getUserId } from "./auth";
import { pool } from "./db";

type Channel = { id: number; url: string; name: string | null };

// There is no Row Level Security: every query here must be scoped to user_id.
export const getChannels = async () => {
  const userId = await getUserId();

  if (!userId) {
    return [];
  }

  return await unstable_cache(
    async () => {
      const res = await pool.query<Channel>(
        "SELECT id, url, name FROM channels WHERE user_id = $1 ORDER BY id",
        [userId]
      );
      return res.rows;
    },
    // "unique": lists cached before duplicates were removed must not be used.
    ["unique-channels", userId],
    { tags: ["channels"] }
  )();
};

// Returns the id of the subscription, which may already exist.
export const addChannel = async (url: string, name: string) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  // The no-op update makes RETURNING include an existing row.
  const res = await pool.query<{ id: number }>(
    `INSERT INTO channels (url, name, user_id) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, md5(url)) DO UPDATE SET url = excluded.url
     RETURNING id`,
    [url, name, userId]
  );
  updateTag("channels");
  return res.rows[0].id;
};

export const renameChannel = async (id: number, name: string) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  await pool.query(
    "UPDATE channels SET name = $1 WHERE id = $2 AND user_id = $3",
    [name, id, userId]
  );
  updateTag("channels");
};

export const removeChannel = async (id: number) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  await pool.query("DELETE FROM channels WHERE id = $1 AND user_id = $2", [
    id,
    userId,
  ]);
  updateTag("channels");
};
