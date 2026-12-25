import { getUserId } from "./auth";
import { ACCESSIBLE, type ListItem } from "./items";
import { limiter } from "./limits";
import { makeExcerpt, matchPattern, parseQuery } from "./searchQuery";

export const MAX_RESULTS = 50;

type Result = Pick<ListItem, "id" | "title" | "published_at"> & {
  channel_id: number | null; // null: saved from a feed no longer followed
  name: string | null;
  url: string;
  part: string;
  start: number;
};

const limited = limiter({
  running: 2,
  wait: 3_000,
  busy: "Your last search is still running. Try again in a moment",
  crowded: "Too many people are searching. Try again in a moment",
  slow: "This search took too long. Try more specific words",
});

// The articles that contain every word of the query, newest first.
// Throws a LoadError if that takes too long.
export const searchItems = async (text: string) => {
  const userId = await getUserId();
  const query = parseQuery(text);
  if (!userId || query.literal.length + query.other.length === 0) return [];

  // Words are quoted, so nothing the user types is read as an operator. The
  // parts of a literal word need not follow each other in the index, because it
  // does not know the positions in long texts; strpos has the last say.
  const res = await limited(userId, (client) =>
    client.query<Result>(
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
               THEN strpos(items.title || ' ' || coalesce(search_text, excerpt), word)
               ELSE strpos(lower(items.title || ' ' || coalesce(search_text, excerpt)), lower(word))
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
      [
        userId,
        query.literal,
        query.other,
        MAX_RESULTS,
        matchPattern(query),
      ]
    )
  );
  return res.rows.map(({ part, start, ...item }) => ({
    ...item,
    excerpt: makeExcerpt(part, start === 1, query),
  }));
};
