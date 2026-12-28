import type { Executor } from "./client";

export type Mute = {
  id: number;
  word: string;
  channel_id: number | null; // null: for all feeds
};

export const mutes = (sql: Executor) => ({
  list: async (userId: string) => {
    const res = await sql.query<Mute>(
      `SELECT id, word, channel_id FROM mutes WHERE user_id = $1
       ORDER BY lower(word), id`,
      [userId]
    );
    return res.rows;
  },

  // The ids of the articles with a muted word. Can take seconds.
  mutedIds: async (userId: string) => {
    const res = await sql.query<{ ids: number[] }>(
      "SELECT coalesce(array_agg(id), '{}') AS ids FROM muted_ids($1) AS id",
      [userId]
    );
    return res.rows[0].ids;
  },

  // How much the user has muted, and whether this word can be added.
  check: async (userId: string, word: string, channelId: number | null) => {
    const res = await sql.query<{
      count: number;
      length: number; // of all words together, with this one
      empty: boolean; // there is nothing in it to look for
      followed: boolean;
    }>(
      `SELECT count(*)::int AS count,
         (coalesce(sum(length(word)), 0) + length($2))::int AS length,
         numnode(phraseto_tsquery('simple', words($2))) = 0 AS empty,
         $3::int IS NULL
           OR EXISTS (SELECT 1 FROM channels WHERE id = $3 AND user_id = $1) AS followed
       FROM mutes WHERE user_id = $1`,
      [userId, word, channelId]
    );
    return res.rows[0];
  },

  insert: async (userId: string, word: string, channelId: number | null) => {
    await sql.query(
      `INSERT INTO mutes (user_id, word, channel_id) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [userId, word, channelId]
    );
  },

  remove: async (userId: string, id: number) => {
    await sql.query("DELETE FROM mutes WHERE id = $1 AND user_id = $2", [id, userId]);
  },

  // For users who follow both feeds: words muted in the old one move to the new one.
  move: async (oldFeedId: number, newFeedId: number) => {
    await sql.query(
      `UPDATE mutes SET channel_id = kept.id FROM channels AS old, channels AS kept
       WHERE mutes.channel_id = old.id AND old.feed_id = $1
         AND kept.feed_id = $2 AND kept.user_id = old.user_id
         AND NOT EXISTS (
           SELECT 1 FROM mutes AS same
           WHERE same.channel_id = kept.id AND lower(same.word) = lower(mutes.word)
         )`,
      [oldFeedId, newFeedId]
    );
  },
});
