import { ACCESSIBLE } from "./accessible";
import type { Executor } from "./client";

type FoundItem = {
  id: number;
  channel_id: number | null; // null: saved from a feed no longer followed
  title: string; // may be empty
  published_at: Date | null;
  name: string | null; // of the feed
  url: string; // of the feed
  part: string; // of the text, from shortly before the first match
  start: number; // where the part begins, from 1
};

export const search = (sql: Executor) => ({
  // For the rest of the transaction. isTimeout recognizes the error.
  limitTime: async (milliseconds: number) => {
    await sql.query("SELECT set_config('statement_timeout', $1, true)", [
      String(milliseconds),
    ]);
  },

  // The articles that contain every word, newest first. They must contain the
  // literal words as they are. The pattern finds the first match.
  // Words are quoted, so nothing the user types is read as an operator. The
  // parts of a literal word need not follow each other in the index, because it
  // does not know the positions in long texts; strpos has the last say.
  find: async (
    userId: string,
    words: { literal: string[]; other: string[]; pattern: string },
    limit: number
  ) => {
    const res = await sql.query<FoundItem>(
      `WITH terms AS (
         SELECT word, literal,
           to_tsquery('simple', '''' || replace(replace(words(word), '\\', '\\\\'), '''', '''''') || ''':*') AS query
         FROM (
           SELECT unnest($2::text[]) AS word, true AS literal
           UNION ALL SELECT unnest($3::text[]), false
         ) AS input
       ),
       query AS (
         SELECT string_agg('(' || CASE WHEN literal
           THEN replace(query::text, '<->', '&') ELSE query::text END || ')', ' & ')::tsquery AS query
         FROM terms WHERE numnode(query) > 0
       ),
       found AS (
         SELECT items.id, channels.id AS channel_id, items.title, published_at, sort_at,
           search_text, excerpt, coalesce(channels.name, feeds.title) AS name, feeds.url
         FROM ${ACCESSIBLE} AND search_vector @@ (SELECT query FROM query)
           AND NOT EXISTS (
             SELECT 1 FROM unnest($2::text[]) AS word
             WHERE CASE WHEN lower(word) = upper(word) -- lower() is slow on long texts
               THEN strpos(items.title || ' ' || coalesce(nullif(search_text, ''), excerpt), word)
               ELSE strpos(lower(items.title || ' ' || coalesce(nullif(search_text, ''), excerpt)), lower(word))
             END = 0
           )
         ORDER BY sort_at DESC, items.id DESC LIMIT $4
       )
       SELECT id, channel_id, title, published_at, name, url, start, substr(text, start, 400) AS part
       FROM found, LATERAL (
         SELECT coalesce(nullif(search_text, ''), excerpt) AS text
       ) AS source, LATERAL (
         SELECT greatest(regexp_instr(text, $5, 1, 1, 0, 'i') - 100, 1) AS start
       ) AS match
       ORDER BY sort_at DESC, id DESC`,
      [userId, words.literal, words.other, limit, words.pattern]
    );
    return res.rows;
  },

  // An article that is new or changed, unless another process prepares it. Locks
  // it, so that its text cannot change before the transaction ends.
  lockUnindexed: async () => {
    const res = await sql.query<{ id: number; html: string }>(
      `SELECT id, concat_ws('<p>', coalesce(content, excerpt), full_html) AS html
       FROM items
       WHERE search_text IS NULL ORDER BY id DESC LIMIT 1 FOR UPDATE SKIP LOCKED`
    );
    return res.rows[0] as { id: number; html: string } | undefined;
  },

  setText: async (itemId: number, text: string) => {
    await sql.query("UPDATE items SET search_text = $2 WHERE id = $1", [itemId, text]);
  },
});
