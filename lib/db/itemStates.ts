import { ACCESSIBLE } from "./accessible";
import type { Executor } from "./client";
import { hidden } from "./items";

export const itemStates = (sql: Executor) => ({
  // Unread keeps the row, so that start_channels does not mark it read again.
  setRead: async (userId: string, itemId: number, read: boolean) => {
    await sql.query(
      `INSERT INTO item_states (user_id, item_id, read_at)
       SELECT $1, items.id, CASE WHEN $3 THEN now() END
       FROM ${ACCESSIBLE} AND items.id = $2
       ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at`,
      [userId, itemId, read]
    );
  },

  // Saving twice keeps the place in the list. Returns false if there is no such
  // article for this user.
  setSaved: async (userId: string, itemId: number, saved: boolean) => {
    const res = await sql.query(
      `INSERT INTO item_states AS state (user_id, item_id, saved_at)
       SELECT $1, items.id, CASE WHEN $3 THEN now() END
       FROM ${ACCESSIBLE} AND items.id = $2
       ON CONFLICT (user_id, item_id) DO UPDATE
         SET saved_at = CASE WHEN $3 THEN coalesce(state.saved_at, now()) END`,
      [userId, itemId, saved]
    );
    return Boolean(res.rowCount);
  },

  // Up to and including the article with this id.
  markAllRead: async (
    userId: string,
    newest: [number, number][],
    includeHidden: boolean,
    mutedIds: number[]
  ) => {
    await sql.query(
      `INSERT INTO item_states AS state (user_id, item_id, read_at)
       SELECT channels.user_id, items.id, now()
       FROM (
           -- A feed sent several times would multiply its articles.
           SELECT channel_id, max(newest) AS newest
           FROM unnest($2::int[], $3::int[]) AS sent (channel_id, newest)
           GROUP BY channel_id
         ) AS seen
         JOIN channels ON channels.id = channel_id AND channels.user_id = $1
         JOIN items ON items.feed_id = channels.feed_id AND items.id <= newest
         LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
       WHERE $4 OR NOT ${hidden("$5")}
       ORDER BY items.id
       ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at
       WHERE state.read_at IS NULL`,
      [
        userId,
        newest.map(([id]) => id),
        newest.map(([, id]) => id),
        includeHidden,
        mutedIds,
      ]
    );
  },

  // Copies states to the matching articles of another feed. Unread articles get
  // a row too, so that start_channels leaves them unread.
  copy: async (oldFeedId: number, pairs: { old_id: number; new_id: number }[]) => {
    await sql.query(
      `WITH pairs AS (SELECT * FROM unnest($2::int[], $3::int[]) AS t (old_id, new_id))
       INSERT INTO item_states (user_id, item_id, read_at, saved_at)
       SELECT user_id, new_id, max(read_at), max(saved_at)
       FROM (
         SELECT user_id, new_id, read_at, saved_at
         FROM item_states JOIN pairs ON item_id = old_id
         UNION ALL
         SELECT user_id, new_id, NULL, NULL FROM channels, pairs WHERE feed_id = $1
       ) AS states
       GROUP BY user_id, new_id
       ON CONFLICT (user_id, item_id) DO UPDATE SET
         read_at = coalesce(item_states.read_at, excluded.read_at),
         saved_at = coalesce(item_states.saved_at, excluded.saved_at)`,
      [oldFeedId, pairs.map((pair) => pair.old_id), pairs.map((pair) => pair.new_id)]
    );
  },
});
