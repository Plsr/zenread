import { getUserId } from "./auth";
import { pool } from "./db";
import type { ListItem } from "./items";
import { makeExcerpt, matchPattern, parseQuery } from "./searchQuery";

export const MAX_RESULTS = 50;

type Result = Omit<ListItem, "excerpt"> & {
  channel_id: number;
  part: string;
  start: number;
};

// The articles that contain every word of the query, newest first.
export const searchItems = async (text: string) => {
  const query = parseQuery(text);
  if (query.literal.length + query.other.length === 0) return [];

  // Words are quoted, so nothing the user types is read as an operator. The
  // parts of a literal word need not follow each other in the index, because it
  // does not know the positions in long texts; strpos has the last say.
  const res = await pool.query<Result>(
    `WITH terms AS (
       SELECT word, literal,
         to_tsquery('simple', '''' || replace(replace(words(word), '\\', '\\\\'), '''', '''''') || ''':*') AS query
       FROM (
         SELECT unnest($1::text[]) AS word, true AS literal
         UNION ALL SELECT unnest($2::text[]), false
       ) AS input
     ),
     query AS (
       SELECT string_agg('(' || CASE WHEN literal
         THEN replace(query::text, '<->', '&') ELSE query::text END || ')', ' & ')::tsquery AS query
       FROM terms WHERE numnode(query) > 0
     ),
     found AS (
       SELECT items.id, channels.id AS channel_id, title, published_at, sort_at,
         search_text, excerpt
       FROM items JOIN channels USING (feed_id), query
       WHERE user_id = $3 AND search_vector @@ query
         AND NOT EXISTS (
           SELECT 1 FROM unnest($1::text[]) AS word
           WHERE CASE WHEN lower(word) = upper(word) -- lower() is slow on long texts
             THEN strpos(title || ' ' || coalesce(search_text, excerpt), word)
             ELSE strpos(lower(title || ' ' || coalesce(search_text, excerpt)), lower(word))
           END = 0
         )
       ORDER BY sort_at DESC, items.id DESC LIMIT $4
     )
     SELECT id, channel_id, title, published_at, start, substr(text, start, 400) AS part
     FROM found, LATERAL (
       SELECT coalesce(nullif(search_text, ''), excerpt) AS text
     ) AS source, LATERAL (
       SELECT greatest(regexp_instr(text, $5, 1, 1, 0, 'i') - 100, 1) AS start
     ) AS match
     ORDER BY sort_at DESC, id DESC`,
    [
      query.literal,
      query.other,
      await getUserId(),
      MAX_RESULTS,
      matchPattern(query),
    ]
  );
  return res.rows.map(({ part, start, ...item }) => ({
    ...item,
    excerpt: makeExcerpt(part, start === 1, query),
  }));
};
