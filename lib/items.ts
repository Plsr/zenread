import { getUserId } from "./auth";
import { pool } from "./db";

export type ListItem = {
  id: number;
  title: string; // may be empty
  excerpt: string; // plain text
  published_at: Date | null;
  read: boolean;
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
    `SELECT items.id, title, excerpt, published_at, read_at IS NOT NULL AS read
     FROM items JOIN channels USING (feed_id)
       LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
     WHERE channels.id = $1 AND channels.user_id = $2
     ORDER BY sort_at DESC, items.id DESC`,
    [channelId, await getUserId()]
  );
  return res.rows;
};

export const getItem = async (channelId: number, itemId: number) => {
  // Ids come from the URL; Postgres raises an error for anything else.
  if (!Number.isInteger(itemId) || Math.abs(itemId) > 2 ** 31 - 1) return;

  const res = await pool.query<FullItem>(
    `SELECT items.id, items.title, link, content, published_at, base_url,
       read_at IS NOT NULL AS read
     FROM items JOIN channels USING (feed_id) JOIN feeds ON feeds.id = feed_id
       LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
     WHERE channels.id = $1 AND channels.user_id = $2 AND items.id = $3`,
    [channelId, await getUserId(), itemId]
  );
  return res.rows[0] as FullItem | undefined;
};

// Unread keeps the row, so that start_channels does not mark it read again.
export const setRead = async (
  channelId: number,
  itemId: number,
  read: boolean
) => {
  await pool.query(
    `INSERT INTO item_states (user_id, item_id, read_at)
     SELECT user_id, items.id, CASE WHEN $4 THEN now() END
     FROM items JOIN channels USING (feed_id)
     WHERE channels.id = $1 AND user_id = $2 AND items.id = $3
     ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at`,
    [channelId, await getUserId(), itemId, read]
  );
};

// Pass the highest id in the list the user saw: ids only grow within a feed, so
// articles that arrived since stay unread, whatever their date.
export const markAllRead = async (channelId: number, lastId: number) => {
  await pool.query(
    `INSERT INTO item_states AS state (user_id, item_id, read_at)
     SELECT user_id, items.id, now()
     FROM items JOIN channels USING (feed_id)
     WHERE channels.id = $1 AND user_id = $2 AND items.id <= $3
     ORDER BY items.id
     ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at
     WHERE state.read_at IS NULL`,
    [channelId, await getUserId(), lastId]
  );
};
