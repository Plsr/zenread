import { getUserId } from "./auth";
import { pool } from "./db";
import { canSave, transaction } from "./refresh";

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
  saved: boolean;
  channel_id: number | null; // null if the user no longer follows the feed
  name: string | null; // of the feed
  url: string; // of the feed
};

export type SavedItem = Omit<ListItem, "read"> & Pick<FullItem, "name" | "url">;

// Items are shared by all users: every query must go through a subscription or
// the user's own item_states. This one is for single items, with the user's id
// as $1: allowed are those of a followed feed and those the user saved.
export const ACCESSIBLE = `
  items JOIN feeds ON feeds.id = items.feed_id
    LEFT JOIN channels ON channels.feed_id = feeds.id AND channels.user_id = $1
    LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = $1
  WHERE (channels.id IS NOT NULL OR saved_at IS NOT NULL)`;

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

// Newest saved first, also those of feeds the user no longer follows.
export const getSavedItems = async () => {
  const res = await pool.query<SavedItem>(
    `SELECT items.id, items.title, excerpt, published_at,
       coalesce(channels.name, feeds.title) AS name, feeds.url
     FROM item_states JOIN items ON items.id = item_id
       JOIN feeds ON feeds.id = items.feed_id
       LEFT JOIN channels ON channels.feed_id = feeds.id AND channels.user_id = $1
     WHERE item_states.user_id = $1 AND saved_at IS NOT NULL
     ORDER BY saved_at DESC, items.id DESC`,
    [await getUserId()]
  );
  return res.rows;
};

export const getItem = async (itemId: number) => {
  // Ids come from the URL; Postgres raises an error for anything else.
  if (!Number.isInteger(itemId) || Math.abs(itemId) > 2 ** 31 - 1) return;

  const res = await pool.query<FullItem>(
    `SELECT items.id, items.title, link, content, published_at, base_url,
       read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
       channels.id AS channel_id, coalesce(channels.name, feeds.title) AS name, feeds.url
     FROM ${ACCESSIBLE} AND items.id = $2`,
    [await getUserId(), itemId]
  );
  return res.rows[0] as FullItem | undefined;
};

// Unread keeps the row, so that start_channels does not mark it read again.
export const setRead = async (itemId: number, read: boolean) => {
  await pool.query(
    `INSERT INTO item_states (user_id, item_id, read_at)
     SELECT $1, items.id, CASE WHEN $3 THEN now() END
     FROM ${ACCESSIBLE} AND items.id = $2
     ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at`,
    [await getUserId(), itemId, read]
  );
};

// Unsaving an article of a feed the user no longer follows makes it unavailable,
// so without confirmed, this changes nothing and returns "unconfirmed".
export const setSaved = async (
  itemId: number,
  saved: boolean,
  confirmed: boolean
): Promise<"done" | "gone" | "unconfirmed" | "full"> => {
  const userId = await getUserId();
  if (!userId) return "gone";

  return transaction(async (client) => {
    if (!saved && !confirmed) {
      // Locked, so that the subscription cannot end in between.
      const followed = await client.query(
        `SELECT 1 FROM items JOIN channels USING (feed_id)
         WHERE items.id = $1 AND user_id = $2 FOR KEY SHARE OF channels`,
        [itemId, userId]
      );
      if (!followed.rowCount) return "unconfirmed";
    }
    // Waits for a clean-up that may be deleting this article, and makes the
    // next one wait: a DELETE would not notice that it was saved meanwhile.
    await client.query(
      "SELECT 1 FROM feeds WHERE id = (SELECT feed_id FROM items WHERE id = $1) FOR SHARE",
      [itemId]
    );
    if (saved && !(await canSave(client, userId, itemId))) return "full";
    // Saving twice keeps the place in the list.
    const res = await client.query(
      `INSERT INTO item_states AS state (user_id, item_id, saved_at)
       SELECT $1, items.id, CASE WHEN $3 THEN now() END
       FROM ${ACCESSIBLE} AND items.id = $2
       ON CONFLICT (user_id, item_id) DO UPDATE
         SET saved_at = CASE WHEN $3 THEN coalesce(state.saved_at, now()) END`,
      [userId, itemId, saved]
    );
    return res.rowCount ? "done" : "gone";
  });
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
