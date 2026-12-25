import { setTimeout } from "node:timers/promises";
import { getUserId } from "./auth";
import { LoadError } from "./fetchUrl";
import { ACCESSIBLE, type ListItem } from "./items";
import { transaction } from "./refresh";
import { makeExcerpt, matchPattern, parseQuery } from "./searchQuery";

export const MAX_RESULTS = 50;

type Result = Pick<ListItem, "id" | "title" | "published_at"> & {
  channel_id: number | null; // null: saved from a feed no longer followed
  name: string | null;
  url: string;
  part: string;
  start: number;
};

// A search can take seconds, and every page needs a database connection. So
// searches get few of them, one per user, and not for long.
// ponytail: counted per process; use database locks with several app servers.
const MAX_RUNNING = 2; // of the 10 connections in the pool
const TIMEOUT = 3_000;
const running = new Set<string>();

const limited = async <T>(userId: string, run: () => Promise<T>) => {
  for (
    const end = Date.now() + TIMEOUT;
    running.has(userId) || running.size >= MAX_RUNNING;
    await setTimeout(50)
  ) {
    if (Date.now() > end) {
      throw new LoadError(
        running.has(userId)
          ? "Your last search is still running. Try again in a moment"
          : "Too many people are searching. Try again in a moment"
      );
    }
  }
  running.add(userId);
  try {
    return await run();
  } catch (error) {
    // Postgres: query_canceled, by the timeout
    if ((error as { code?: string }).code !== "57014") throw error;
    throw new LoadError("This search took too long. Try more specific words");
  } finally {
    running.delete(userId);
  }
};

// The articles that contain every word of the query, newest first.
// Throws a LoadError if that takes too long.
export const searchItems = async (text: string) => {
  const userId = await getUserId();
  const query = parseQuery(text);
  if (!userId || query.literal.length + query.other.length === 0) return [];

  // Words are quoted, so nothing the user types is read as an operator. The
  // parts of a literal word need not follow each other in the index, because it
  // does not know the positions in long texts; strpos has the last say.
  const res = await limited(userId, () =>
    transaction(async (client) => {
      await client.query(`SET LOCAL statement_timeout = ${TIMEOUT}`);
      return client.query<Result>(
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
      );
    })
  );
  return res.rows.map(({ part, start, ...item }) => ({
    ...item,
    excerpt: makeExcerpt(part, start === 1, query),
  }));
};
