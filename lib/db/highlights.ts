import type { Executor } from "./client";

export type StoredHighlight = {
  id: number;
  quote: string; // empty for a note on the whole article
  position: number;
  note: string;
};

export type NewHighlight = Omit<StoredHighlight, "id"> & {
  title: string;
  link: string;
  feedName: string;
  date: Date | null;
};

type ListedHighlight = StoredHighlight & {
  item_id: number;
  title: string; // may be empty
  link: string; // may be empty
  feed_name: string;
  published_at: Date | null;
  channel_id: number | null; // null if the user no longer follows the feed
  saved: boolean;
};

export const highlights = (sql: Executor) => ({
  listForItem: async (userId: string, itemId: number) => {
    const res = await sql.query<StoredHighlight>(
      `SELECT id, quote, position, note FROM highlights
       WHERE user_id = $1 AND item_id = $2 ORDER BY position, id`,
      [userId, itemId]
    );
    return res.rows;
  },

  // Newest first, also those of articles that are gone.
  list: async (userId: string) => {
    const res = await sql.query<ListedHighlight>(
      `SELECT highlights.id, highlights.item_id, quote, position, note, highlights.title,
         highlights.link, feed_name, highlights.published_at,
         channels.id AS channel_id, saved_at IS NOT NULL AS saved
       FROM highlights LEFT JOIN items ON items.id = highlights.item_id
         LEFT JOIN channels ON channels.feed_id = items.feed_id AND channels.user_id = $1
         LEFT JOIN item_states ON item_states.item_id = items.id AND item_states.user_id = $1
       WHERE highlights.user_id = $1
       ORDER BY highlights.created_at DESC, highlights.id DESC`,
      [userId]
    );
    return res.rows;
  },

  // How many bytes all of the user's take up
  size: async (userId: string) => {
    const res = await sql.query<{ size: number }>(
      `SELECT coalesce(sum(octet_length(quote) + octet_length(note) + octet_length(title)
         + octet_length(link) + octet_length(feed_name)), 0)::float8 AS size
       FROM highlights WHERE user_id = $1`,
      [userId]
    );
    return res.rows[0].size;
  },

  insert: async (userId: string, itemId: number, highlight: NewHighlight) => {
    const res = await sql.query<{ id: number }>(
      `INSERT INTO highlights
         (user_id, item_id, quote, position, note, title, link, feed_name, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        userId,
        itemId,
        highlight.quote,
        highlight.position,
        highlight.note,
        highlight.title,
        highlight.link,
        highlight.feedName,
        highlight.date,
      ]
    );
    return res.rows[0].id;
  },

  // Returns false if there is no such highlight.
  setNote: async (userId: string, id: number, note: string) => {
    const res = await sql.query(
      "UPDATE highlights SET note = $3 WHERE id = $2 AND user_id = $1",
      [userId, id, note]
    );
    return Boolean(res.rowCount);
  },

  remove: async (userId: string, ids: number[]) => {
    await sql.query("DELETE FROM highlights WHERE user_id = $1 AND id = ANY ($2::int[])", [
      userId,
      ids,
    ]);
  },

  // To the same articles in another feed
  move: async (pairs: { old_id: number; new_id: number }[]) => {
    await sql.query(
      `UPDATE highlights SET item_id = new_id
       FROM unnest($1::int[], $2::int[]) AS pairs (old_id, new_id)
       WHERE item_id = old_id`,
      [pairs.map((pair) => pair.old_id), pairs.map((pair) => pair.new_id)]
    );
  },
});
