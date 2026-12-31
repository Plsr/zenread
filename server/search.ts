import "server-only";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import { makeExcerpt, matchPattern, parseQuery } from "@/lib/feeds/searchQuery";
import { searchText } from "@/lib/feeds/searchText";
import { oneAtATime } from "@/lib/once";
import type { SearchResult } from "@/lib/types";
import { accessible, NAME } from "./access";
import { signedIn } from "./auth";
import { fragment, limiter, transaction } from "./db";

export const MAX_RESULTS = 50; // with this many, there may be more

const limited = limiter({
  running: 2,
  wait: 3_000,
  busy: "Your last search is still running. Try again in a moment",
  crowded: "Too many people are searching. Try again in a moment",
  slow: "This search took too long. Try more specific words",
});

const TEXT = fragment`coalesce(nullif(search_text, ''), excerpt)`;

// The articles that contain every word, newest first. Words are quoted, so nothing
// the user types is read as an operator. The parts of a literal word need not
// follow each other in the index, because it does not know the positions in long
// texts; strpos has the last say.
export const searchItems = signedIn(async (userId: string, text: string): Promise<SearchResult[]> => {
  const query = parseQuery(text);
  const { literal, other } = query;
  if (literal.length + other.length === 0) return [];

  const found = await limited(
    userId,
    (sql) => sql<{
      id: number;
      channel_id: number | null; // null: saved from a feed no longer followed
      title: string;
      published_at: Date | null;
      name: string | null; // of the feed
      url: string; // of the feed
      part: string; // of the text, from shortly before the first match
      start: number; // where the part begins, from 1
    }>`
      WITH terms AS (
        SELECT word, literal,
          to_tsquery('simple', '''' || replace(replace(words(word), '\\', '\\\\'), '''', '''''') || ''':*') AS query
        FROM (
          SELECT unnest(${literal}::text[]) AS word, true AS literal
          UNION ALL SELECT unnest(${other}::text[]), false
        ) AS input
      ),
      query AS (
        SELECT string_agg('(' || CASE WHEN literal
          THEN replace(query::text, '<->', '&') ELSE query::text END || ')', ' & ')::tsquery AS query
        FROM terms WHERE numnode(query) > 0
      ),
      found AS (
        SELECT items.id, channels.id AS channel_id, items.title, published_at, sort_at,
          search_text, excerpt, ${NAME} AS name, feeds.url
        FROM ${accessible(userId)} AND search_vector @@ (SELECT query FROM query)
          AND NOT EXISTS (
            SELECT 1 FROM unnest(${literal}::text[]) AS word
            WHERE CASE WHEN lower(word) = upper(word) -- lower() is slow on long texts
              THEN strpos(items.title || ' ' || ${TEXT}, word)
              ELSE strpos(lower(items.title || ' ' || ${TEXT}), lower(word))
            END = 0
          )
        ORDER BY sort_at DESC, items.id DESC LIMIT ${MAX_RESULTS}
      )
      SELECT id, channel_id, title, published_at, name, url, start, substr(text, start, 400) AS part
      FROM found, LATERAL (SELECT ${TEXT} AS text) AS source, LATERAL (
        SELECT greatest(regexp_instr(text, ${matchPattern(query)}, 1, 1, 0, 'i') - 100, 1) AS start
      ) AS match
      ORDER BY sort_at DESC, id DESC`
  );

  return found.map((item) => ({
    id: item.id,
    listId: String(item.channel_id ?? "saved"),
    title: articleTitle(item.title),
    feedName: feedName(item),
    date: displayDate(item.published_at),
    // The matches are enclosed in \u0001 and \u0002, so every second part is one.
    excerpt: makeExcerpt(item.part, item.start === 1, query)
      .split(/[\u0001\u0002]/)
      .map((text, i) => ({ text, isMatch: i % 2 === 1 }))
      .filter(({ text }) => text),
  }));
});

// Prepares one new or changed article for the search. Locks it, so that its text
// cannot change meanwhile. Returns false if there is none left.
const indexNextItem = () =>
  transaction(async (sql) => {
    const [item] = await sql<{ id: number; html: string }>`
      SELECT id, coalesce(content, excerpt) AS html FROM items
      WHERE search_text IS NULL ORDER BY id DESC LIMIT 1 FOR UPDATE SKIP LOCKED`;
    if (!item) return false;
    await sql`UPDATE items SET search_text = ${searchText(item.html)} WHERE id = ${item.id}`;
    return true;
  });

// One after the other, so that it never blocks the server for long
export const indexItems = oneAtATime("Indexing articles", async () => {
  while (await indexNextItem());
});
