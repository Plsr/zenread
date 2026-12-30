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

  // Marks several articles as read or saved, or not. Unread keeps the row, as in
  // setRead. What is already set keeps its time.
  setMany: async (
    userId: string,
    itemIds: number[],
    state: "read" | "saved",
    value: boolean
  ) => {
    const column = state === "read" ? "read_at" : "saved_at";
    await sql.query(
      `INSERT INTO item_states AS state (user_id, item_id, ${column})
       SELECT $1, items.id, CASE WHEN $3 THEN now() END
       FROM ${ACCESSIBLE} AND items.id = ANY ($2::int[])
       ORDER BY items.id
       ON CONFLICT (user_id, item_id) DO UPDATE
         SET ${column} = CASE WHEN $3 THEN coalesce(state.${column}, now()) END`,
      [userId, itemIds, value]
    );
  },

  // Those that arrived until then, in microseconds, or all if it is 0. Hidden
  // articles stay unread.
  markFeedRead: async (
    userId: string,
    channelId: number,
    until: number,
    mutedIds: number[]
  ) => {
    await sql.query(
      `INSERT INTO item_states AS state (user_id, item_id, read_at)
       SELECT channels.user_id, items.id, now()
       FROM items JOIN channels USING (feed_id)
         LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
       WHERE channels.id = $2 AND channels.user_id = $1 AND NOT ${hidden("$4")}
         AND ($3::float8 = 0 OR items.created_at <= to_timestamp($3 / 1000000))
       ORDER BY items.id
       ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at
       WHERE state.read_at IS NULL`,
      [userId, channelId, until, mutedIds]
    );
  },

  // Up to and including the article with this id. Returns the time
  // it set in microseconds, or null if none was unread. Those that had a row get
  // one microsecond more, so that undoMarkAllRead can tell them apart.
  markAllRead: async (
    userId: string,
    newest: [number, number][],
    includeHidden: boolean,
    mutedIds: number[]
  ): Promise<number | null> => {
    const res = await sql.query<{ marked: number }>(
      `WITH marked AS (
         INSERT INTO item_states AS state (user_id, item_id, read_at)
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
         ON CONFLICT (user_id, item_id) DO UPDATE
           SET read_at = excluded.read_at + interval '1 microsecond'
         WHERE state.read_at IS NULL
         RETURNING 1
       )
       SELECT (extract(epoch FROM now()) * 1000000)::float8 AS marked
       WHERE EXISTS (SELECT FROM marked)`,
      [
        userId,
        newest.map(([id]) => id),
        newest.map(([, id]) => id),
        includeHidden,
        mutedIds,
      ]
    );
    return res.rows[0]?.marked ?? null;
  },

  // Pass what markAllRead returned. Rows that it added are deleted again, unless
  // the article was saved since: with a row, an article is never hidden for its age.
  undoMarkAllRead: async (userId: string, marked: number, exceptIds: number[]) => {
    await sql.query(
      `WITH added AS (
         DELETE FROM item_states
         WHERE user_id = $1 AND item_id <> ALL ($3::int[]) AND saved_at IS NULL
           AND read_at = timestamptz 'epoch' + $2::float8 * interval '1 microsecond'
       )
       UPDATE item_states SET read_at = NULL
       WHERE user_id = $1 AND item_id <> ALL ($3::int[])
         AND (read_at = timestamptz 'epoch' + ($2::float8 + 1) * interval '1 microsecond'
           OR saved_at IS NOT NULL
             AND read_at = timestamptz 'epoch' + $2::float8 * interval '1 microsecond')`,
      [userId, marked, exceptIds]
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
