import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "./db.ts";
import { type Feed, type Item, parseFeed } from "./feed.ts";
import { fetchUrl, LoadError } from "./fetchUrl.ts";
import { htmlToText, MAX_LENGTH } from "./sanitize.ts";

const WORKERS = 8; // fewer than the connections in the pool
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type ClaimedFeed = {
  id: number;
  url: string;
  etag: string | null;
  last_modified: string | null;
  error_count: number;
};

const hash = (item: Item) =>
  createHash("sha256")
    .update(JSON.stringify([item.title || item.content, item.date]))
    .digest("hex");

// Ids or links that different articles have in common
const shared = (items: Item[], field: "id" | "link") => {
  const first = new Map<string, Item>();
  const result = new Set<string>();
  for (const item of items) {
    const other = first.get(item[field]);
    if (!other) first.set(item[field], item);
    else if (other.link !== item.link || hash(other) !== hash(item)) {
      result.add(item[field]);
    }
  }
  return result;
};

// What identifies each article within its feed: the feed's own id, else the
// link, else its title and date. An id or link that the feed repeats for
// different articles identifies none of them.
export const itemGuids = (items: Item[]) => {
  const ids = shared(items, "id");
  const links = shared(items, "link");
  return items.map(
    (item) =>
      (!ids.has(item.id) && item.id) ||
      (!links.has(item.link) && item.link) ||
      hash(item)
  );
};

// Milliseconds until a failing feed is tried again: 1, 2, 4 ... 24 hours.
export const retryDelay = (errorCount: number, retryAfter?: string) => {
  const seconds = Number(retryAfter);
  const asked = isNaN(seconds) ? Date.parse(retryAfter!) - Date.now() : seconds * 1000;
  return Math.min(Math.max(HOUR * 2 ** (errorCount - 1), asked || 0), DAY);
};

// Up to 10% more, so feeds added together do not stay in step.
const jitter = (ms: number) => ms * (1 + Math.random() * 0.1);

// Saves the articles and marks the feed as fetched. Needs a transaction.
export const storeFeed = async (
  client: PoolClient,
  feedId: number,
  feed: Feed
) => {
  // First, because it also locks the feed against a parallel store.
  await client.query(
    `UPDATE feeds SET title = $2, etag = $3, last_modified = $4,
       fetched_at = now(), succeeded_at = now(), error = NULL, error_count = 0,
       next_fetch_at = now() + $5 * interval '1 ms'
     WHERE id = $1`,
    [
      feedId,
      feed.title,
      feed.etag,
      feed.lastModified,
      jitter(HOUR),
    ]
  );

  // The first of equal ones wins; one statement cannot update a row twice.
  const guids = itemGuids(feed.items);
  const items = new Map<string, Item>();
  feed.items.forEach((item, i) => {
    if (!items.has(guids[i])) items.set(guids[i], item);
  });
  const rows = [...items.values()];

  // Some feeds, such as the BBC's, change an article's id when they edit it.
  // A new id takes over the stored article with the same link if its old id is
  // gone. Links that several articles share, or to a home page, say nothing.
  await client.query(
    `UPDATE items SET guid = new.guid
     FROM (
       SELECT min(guid) AS guid, link FROM unnest($2::text[], $3::text[]) AS t (guid, link)
       GROUP BY link HAVING count(*) = 1 AND link !~ '^https?://[^/]*/?$'
     ) AS new
     WHERE feed_id = $1 AND items.link = new.link AND items.guid <> ALL ($2::text[])
       AND NOT EXISTS (
         SELECT 1 FROM items AS other
         WHERE other.feed_id = $1 AND other.id <> items.id
           AND (other.link = new.link OR md5(other.guid) = md5(new.guid))
       )`,
    [feedId, [...items.keys()], rows.map((item) => item.link)]
  );

  // Bottom up, so articles without a date keep the feed's order by id.
  await client.query(
    `INSERT INTO items (feed_id, guid, title, link, excerpt, content, published_at)
     SELECT $1, guid, title, link, excerpt, content, published_at
     FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::timestamptz[])
       WITH ORDINALITY AS t (guid, title, link, excerpt, content, published_at, position)
     ORDER BY position DESC
     ON CONFLICT (feed_id, md5(guid)) DO UPDATE SET
       title = excluded.title, link = excluded.link, excerpt = excluded.excerpt,
       content = excluded.content, published_at = excluded.published_at, in_feed = true
     WHERE (items.title, items.link, items.excerpt, items.content, items.published_at, items.in_feed)
       IS DISTINCT FROM
       (excluded.title, excluded.link, excluded.excerpt, excluded.content, excluded.published_at, true)`,
    [
      feedId,
      [...items.keys()],
      rows.map((item) => item.title),
      rows.map((item) => item.link),
      rows.map((item) => htmlToText(item.summary).slice(0, 300)),
      rows.map((item) => (item.content.length > MAX_LENGTH ? null : item.content)),
      rows.map((item) => item.date),
    ]
  );
  await client.query(
    "UPDATE items SET in_feed = false WHERE feed_id = $1 AND in_feed AND guid <> ALL ($2::text[])",
    [feedId, [...items.keys()]]
  );

  // An article still in the feed must stay: it would come back as unread.
  await client.query(
    `DELETE FROM items USING (
       SELECT id, row_number() OVER (ORDER BY sort_at DESC, id DESC) AS rank
       FROM items WHERE feed_id = $1
     ) AS ranked
     WHERE items.id = ranked.id AND NOT items.in_feed
       AND (rank > 1000 OR (rank > 100 AND items.sort_at < now() - interval '90 days'))
       AND NOT EXISTS (
         SELECT 1 FROM item_states WHERE item_id = items.id AND saved_at IS NOT NULL
       )`,
    [feedId]
  );
};

export const transaction = async <T>(run: (client: PoolClient) => Promise<T>) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    client.release();
    return result;
  } catch (error) {
    // Closes the connection, which also rolls back.
    client.release(true);
    throw error;
  }
};

// Takes the next due feed. Moving next_fetch_at reserves it: no other process
// gets it, and if this one dies the feed is due again ten minutes later.
const claimFeed = async () => {
  const res = await pool.query<ClaimedFeed>(
    `UPDATE feeds SET fetched_at = now(), next_fetch_at = now() + interval '10 minutes'
     WHERE id = (
       SELECT id FROM feeds WHERE next_fetch_at <= now()
         AND EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
       ORDER BY next_fetch_at LIMIT 1 FOR UPDATE SKIP LOCKED
     )
     RETURNING id, url, etag, last_modified, error_count`
  );
  return res.rows[0];
};

const refreshFeed = async (feed: ClaimedFeed) => {
  let retryAfter;
  try {
    const response = await fetchUrl(feed.url, {
      ...(feed.etag && { "if-none-match": feed.etag }),
      ...(feed.last_modified && { "if-modified-since": feed.last_modified }),
    });
    if (response.status === 304) {
      await pool.query(
        `UPDATE feeds SET succeeded_at = now(), error = NULL, error_count = 0,
           next_fetch_at = now() + $2 * interval '1 ms' WHERE id = $1`,
        [feed.id, jitter(HOUR)]
      );
      return;
    }
    retryAfter = response.headers["retry-after"];
    const parsed = parseFeed(response);
    await transaction((client) => storeFeed(client, feed.id, parsed));
  } catch (error) {
    if (!(error instanceof LoadError)) {
      console.error("Failed to refresh feed", feed.id, error);
    }
    await pool.query(
      `UPDATE feeds SET error = $2, error_count = $3,
         next_fetch_at = now() + $4 * interval '1 ms' WHERE id = $1`,
      [
        feed.id,
        error instanceof LoadError ? error.message : "Could not read this feed",
        feed.error_count + 1,
        jitter(retryDelay(feed.error_count + 1, retryAfter)),
      ]
    );
  }
};

const workers = new Set<Promise<void>>();

const work = async () => {
  for (let feed; (feed = await claimFeed()); ) {
    await refreshFeed(feed);
  }
};

// Fetches every due feed, a few at a time. Slow feeds hold up only their own
// worker, since a call while others are busy adds the missing workers.
export const refreshDue = async () => {
  while (workers.size < WORKERS) {
    const worker = work()
      .catch((error) => console.error("Refresh worker failed", error))
      .finally(() => workers.delete(worker));
    workers.add(worker);
  }
  await Promise.all(workers);
};

const tick = async () => {
  try {
    await pool.query(
      `INSERT INTO heartbeat DEFAULT VALUES
       ON CONFLICT (id) DO UPDATE SET beat_at = now()`
    );
    await pool.query(
      `DELETE FROM feeds
       WHERE NOT EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
         AND NOT EXISTS (
           SELECT 1 FROM items JOIN item_states ON item_id = items.id
           WHERE items.feed_id = feeds.id AND saved_at IS NOT NULL
         )`
    );
  } catch (error) {
    console.error("Refresh loop failed", error);
  }
  void refreshDue();
};

export const startRefreshLoop = () => {
  setInterval(tick, 60_000);
  void tick();
};
