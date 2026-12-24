import { getUserId } from "./auth";
import { pool } from "./db";

export type ListItem = {
  id: number;
  title: string; // may be empty
  excerpt: string; // plain text
  published_at: Date | null;
};

export type FullItem = Omit<ListItem, "excerpt"> & {
  link: string; // may be empty
  base_url: string; // of the feed, for articles without a link
  content: string | null; // unsafe HTML, null if too long to show
};

// Items are shared by all users: every query must go through a subscription.
// There is no limit here because storeFeed caps how many a feed keeps.
export const getItems = async (channelId: number) => {
  const res = await pool.query<ListItem>(
    `SELECT items.id, title, excerpt, published_at
     FROM items JOIN channels USING (feed_id)
     WHERE channels.id = $1 AND user_id = $2
     ORDER BY sort_at DESC, items.id DESC`,
    [channelId, await getUserId()]
  );
  return res.rows;
};

export const getItem = async (channelId: number, itemId: number) => {
  // Ids come from the URL; Postgres raises an error for anything else.
  if (!Number.isInteger(itemId) || Math.abs(itemId) > 2 ** 31 - 1) return;

  const res = await pool.query<FullItem>(
    `SELECT items.id, items.title, link, content, published_at, base_url
     FROM items JOIN channels USING (feed_id) JOIN feeds ON feeds.id = feed_id
     WHERE channels.id = $1 AND user_id = $2 AND items.id = $3`,
    [channelId, await getUserId(), itemId]
  );
  return res.rows[0] as FullItem | undefined;
};
