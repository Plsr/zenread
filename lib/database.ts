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
    ["channels", userId],
    { tags: ["channels"] }
  )();
};

export const addChannel = async (url: string, name: string) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  await pool.query(
    "INSERT INTO channels (url, name, user_id) VALUES ($1, $2, $3)",
    [url, name, userId]
  );
  updateTag("channels");
};
