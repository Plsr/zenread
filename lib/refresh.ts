import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { isDatabaseFull, pool } from "./db.ts";
import { type Feed, type Item, parseFeed } from "./feed.ts";
import { fetchUrl, LoadError } from "./fetchUrl.ts";
import { htmlToText, MAX_LENGTH } from "./sanitize.ts";
import { searchText } from "./searchText.ts";

const WORKERS = 8; // fewer than the connections in the pool
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type ClaimedFeed = {
  id: number;
  url: string;
  etag: string | null;
  last_modified: string | null;
  error_count: number;
  moved_to: string | null;
  move_due: boolean;
};

const titleAndDate = (item: Item) => JSON.stringify([item.title, item.date]);

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

// Ids or links that different articles have in common
const shared = (items: Item[], field: "id" | "link") => {
  const first = new Map<string, Item>();
  const result = new Set<string>();
  for (const item of items) {
    const other = first.get(item[field]);
    if (!other) first.set(item[field], item);
    else if (
      other.link !== item.link ||
      other.title !== item.title ||
      other.content !== item.content ||
      other.date?.getTime() !== item.date?.getTime()
    ) {
      result.add(item[field]);
    }
  }
  return result;
};

// What identifies each article within its feed: the feed's own id, else the
// link, else its title and date. An id or link that the feed repeats for
// different articles identifies none of them. Without a date, or if several
// have the same title and date, the text counts too: a duplicate after an edit
// is better than a lost article.
export const itemGuids = (items: Item[]) => {
  const ids = shared(items, "id");
  const links = shared(items, "link");
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(titleAndDate(item), (counts.get(titleAndDate(item)) ?? 0) + 1);
  }
  return items.map(
    (item) =>
      (!ids.has(item.id) && item.id) ||
      (!links.has(item.link) && item.link) ||
      hash(
        item.date && counts.get(titleAndDate(item)) === 1
          ? titleAndDate(item)
          : titleAndDate(item) + item.content
      )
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

// The text stored per feed, without what someone saved: otherwise one reader
// could fill up a feed for all others.
const MAX_FEED_BYTES = 5 * 1024 * 1024;
// Of all articles a user saved, which no clean-up may delete.
const MAX_SAVED_BYTES = 100 * 1024 * 1024;

// The columns of items that hold text from feeds and pages
const SIZE = `(octet_length(guid) + octet_length(title) + octet_length(link)
  + octet_length(excerpt) + coalesce(octet_length(content), 0))`;

// Extracted texts have their own limit per feed, but count as saved.
const SAVED_SIZE = `(${SIZE} + coalesce(octet_length(full_html), 0))`;

// SQL: how much the saved articles of a user take up
const savedBytes = (user: string) => `(
  SELECT coalesce(sum(${SAVED_SIZE}), 0) FROM item_states JOIN items ON items.id = item_id
  WHERE user_id = ${user} AND saved_at IS NOT NULL)`;

// SQL: whether that, plus some bytes, is within the limit
export const roomToSave = (user: string, extra: string) =>
  `(${savedBytes(user)} + ${extra} <= ${MAX_SAVED_BYTES})`;

// Which of these articles the user has no room to save, not counting those that
// are saved already. Locks the user, so that parallel requests cannot exceed the
// limit. Lock the feeds first, as addChannel does.
export const withoutRoom = async (
  client: PoolClient,
  userId: string,
  itemIds: number[]
) => {
  await client.query(`SELECT 1 FROM "user" WHERE id = $1 FOR NO KEY UPDATE`, [userId]);
  const res = await client.query<{ id: number; size: number; used: number }>(
    `SELECT id, ${SAVED_SIZE} AS size, used
     FROM items, (SELECT ${savedBytes("$1")}::float8 AS used) AS saved
     WHERE id = ANY ($2::int[])
       AND feed_id IN (SELECT feed_id FROM channels WHERE user_id = $1)
       AND NOT EXISTS (SELECT 1 FROM item_states
         WHERE item_id = items.id AND user_id = $1 AND saved_at IS NOT NULL)
     ORDER BY id DESC`,
    [userId, itemIds]
  );
  const fits = fitting(
    res.rows.map((item) => item.size),
    res.rows.map(() => -1),
    MAX_SAVED_BYTES - (res.rows[0]?.used ?? 0)
  );
  return res.rows.filter((_, i) => !fits[i]).map((item) => item.id);
};

// Whether the user has room to save this article, or already has.
export const canSave = async (client: PoolClient, userId: string, itemId: number) =>
  (await withoutRoom(client, userId, [itemId])).length === 0;

// Which articles to store, given their sizes and those of their stored
// versions, in the feed's order. What does not grow always fits.
export const fitting = (sizes: number[], stored: number[], room: number) => {
  let total = 0;
  return sizes.map((size, i) => {
    const fits = size <= stored[i] || total + size <= room;
    if (fits) total += size;
    return fits;
  });
};

// Saves the articles, as far as there is room, and marks the feed as fetched.
// Needs a transaction.
export const storeFeed = async (
  client: PoolClient,
  feedId: number,
  feed: Feed
) => {
  // Transactions lock channels before feeds; start_channels needs it below.
  await client.query("LOCK TABLE channels IN ROW EXCLUSIVE MODE");

  // Early, because it also locks the feed against a parallel store.
  await client.query(
    `UPDATE feeds SET title = $2, etag = $3, last_modified = $4,
       fetched_at = now(), succeeded_at = now(), error = NULL, error_count = 0,
       next_fetch_at = now() + $5 * interval '1 ms', base_url = $6
     WHERE id = $1`,
    [
      feedId,
      feed.title,
      feed.etag,
      feed.lastModified,
      jitter(HOUR),
      feed.url,
    ]
  );

  // The first of equal ones wins; one statement cannot update a row twice.
  const guids = itemGuids(feed.items);
  const items = new Map<string, Item>();
  feed.items.forEach((item, i) => {
    if (!items.has(guids[i])) items.set(guids[i], item);
  });
  const keys = [...items.keys()];
  const rows = [...items].map(([guid, item]) => ({
    guid,
    title: item.title,
    link: item.link,
    date: item.date,
    excerpt: htmlToText(item.summary).slice(0, 300),
    content: item.content.length > MAX_LENGTH ? null : item.content,
  }));

  // The BBC counts edits in its ids ("...#1", "...#2"). A new number continues
  // the stored article if the link and the date are the same too. The date tells
  // edits from a page whose separate entries are numbered the same way.
  await client.query(
    `UPDATE items SET guid = renamed.guid
     FROM (
       SELECT DISTINCT ON (stem) old.id, new.guid
       FROM (
         SELECT *, regexp_replace(guid, '#[0-9]+$', '') AS stem
         FROM unnest($2::text[], $3::text[], $4::timestamptz[]) AS t (guid, link, published_at)
       ) AS new
       JOIN items AS old ON old.feed_id = $1 AND old.link = new.link
         AND old.published_at = new.published_at
         AND regexp_replace(old.guid, '#[0-9]+$', '') = stem
       WHERE old.guid <> ALL ($2::text[]) AND NOT EXISTS (
         SELECT 1 FROM items WHERE feed_id = $1 AND md5(guid) = md5(new.guid)
       )
       ORDER BY stem, old.id DESC
     ) AS renamed
     WHERE items.id = renamed.id`,
    [feedId, keys, rows.map((item) => item.link), rows.map((item) => item.date)]
  );
  await client.query(
    `UPDATE items SET left_at = CASE WHEN left_at IS NULL THEN now() END
     WHERE feed_id = $1 AND (left_at IS NULL) <> (guid = ANY ($2::text[]))`,
    [feedId, keys]
  );

  const sizes = rows.map(({ guid, title, link, excerpt, content }) =>
    [guid, title, link, excerpt, content ?? ""].reduce(
      (sum, text) => sum + Buffer.byteLength(text),
      0
    )
  );
  const size = sizes.reduce((sum, size) => sum + size, 0);
  const isFull = await isDatabaseFull(client);
  let kept = rows;
  if (isFull || size > MAX_FEED_BYTES) {
    const res = await client.query<{ guid: string; size: number }>(
      `SELECT guid, ${SIZE} AS size FROM items WHERE feed_id = $1 AND guid = ANY ($2::text[])`,
      [feedId, keys]
    );
    const stored = new Map(res.rows.map((row) => [row.guid, row.size]));
    const fits = fitting(
      sizes,
      keys.map((guid) => stored.get(guid) ?? -1),
      isFull ? -1 : MAX_FEED_BYTES
    );
    kept = rows.filter((_row, i) => fits[i]);
  }
  const leftOut = kept.length < rows.length;

  // A saved article may grow only if someone who saved it has room, or a feed
  // could get around that limit with updates. Otherwise the old version stays.
  // Adds up the saved articles of each saver once, not once per article.
  const frozen = await client.query<{ guid: string }>(
    `WITH grown AS MATERIALIZED (
       SELECT items.id, items.guid FROM unnest($2::text[], $3::int[]) AS new (key, size)
         JOIN items ON feed_id = $1 AND md5(items.guid) = md5(key)
       WHERE size > ${SIZE}
     ), saved AS MATERIALIZED (
       SELECT item_id, user_id FROM grown JOIN item_states ON item_id = id AND saved_at IS NOT NULL
     ), with_room AS MATERIALIZED (
       SELECT user_id FROM (SELECT DISTINCT user_id FROM saved) AS saver
       WHERE ${roomToSave("saver.user_id", "0")}
     )
     SELECT guid FROM grown
     WHERE id IN (SELECT item_id FROM saved)
       AND id NOT IN (SELECT item_id FROM saved JOIN with_room USING (user_id))`,
    [feedId, keys, sizes]
  );
  const isFrozen = new Set(frozen.rows.map((row) => row.guid));
  kept = kept.filter((row) => !isFrozen.has(row.guid));

  // Makes room by deleting the articles that left the feed first.
  await client.query(
    `DELETE FROM items USING (
       SELECT id, sum(${SIZE}) OVER (ORDER BY left_at DESC, sort_at DESC, id DESC) AS total
       FROM items WHERE feed_id = $1 AND left_at IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM item_states WHERE item_id = items.id AND saved_at IS NOT NULL
         )
     ) AS gone
     WHERE items.id = gone.id AND total > $2`,
    [feedId, MAX_FEED_BYTES - size]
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
       content = excluded.content, published_at = excluded.published_at,
       search_text = NULL
     WHERE (items.title, items.link, items.excerpt, items.content, items.published_at)
       IS DISTINCT FROM
       (excluded.title, excluded.link, excluded.excerpt, excluded.content, excluded.published_at)`,
    [
      feedId,
      kept.map((item) => item.guid),
      kept.map((item) => item.title),
      kept.map((item) => item.link),
      kept.map((item) => item.excerpt),
      kept.map((item) => item.content),
      kept.map((item) => item.date),
    ]
  );

  // Counts from when an article left, not from its date: after one faulty
  // response an old one would be deleted, and come back as unread.
  await client.query(
    `DELETE FROM items USING (
       SELECT id, row_number() OVER (ORDER BY left_at DESC NULLS FIRST, sort_at DESC, id DESC) AS rank
       FROM items WHERE feed_id = $1
     ) AS ranked
     WHERE items.id = ranked.id AND left_at IS NOT NULL
       AND (rank > 1000 OR (rank > 100 AND left_at < now() - interval '90 days'))
       AND NOT EXISTS (
         SELECT 1 FROM item_states WHERE item_id = items.id AND saved_at IS NOT NULL
       )`,
    [feedId]
  );
  await client.query("SELECT start_channels($1)", [feedId]);

  // Without the ETag the feed sends everything again, and what was left out
  // gets another chance.
  await client.query(
    `UPDATE feeds SET left_out = $2::text,
       etag = CASE WHEN $3 THEN etag END,
       last_modified = CASE WHEN $3 THEN last_modified END
     WHERE id = $1`,
    [
      feedId,
      !leftOut
        ? null
        : isFull
          ? "zenread has run out of space"
          : "This feed is larger than the 5 MB zenread stores of it",
      kept.length === rows.length,
    ]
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

// Prepares new and changed articles for the search, one at a time so that it
// never blocks the server for long. One pass runs at a time: each uses one of
// the few database connections, and it also finds what is added meanwhile.
let indexing = false;
const indexItems = async () => {
  if (indexing) return;
  indexing = true;
  try {
    await indexAll();
  } catch (error) {
    // The feeds are stored by now, and the next run tries again.
    console.error("Failed to index articles", error);
  } finally {
    indexing = false;
  }
};

const indexAll = async () => {
  for (let found = true; found; ) {
    found = await transaction(async (client) => {
      const res = await client.query<{ id: number; html: string }>(
        `SELECT id, concat_ws('<p>', coalesce(content, excerpt), full_html) AS html
         FROM items
         WHERE search_text IS NULL ORDER BY id DESC LIMIT 1 FOR UPDATE SKIP LOCKED`
      );
      const [item] = res.rows;
      if (!item) return false;
      await client.query("UPDATE items SET search_text = $2 WHERE id = $1", [
        item.id,
        searchText(item.html),
      ]);
      return true;
    });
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
     RETURNING id, url, etag, last_modified, error_count, moved_to,
       coalesce(moved_since < now() - interval '24 hours', false) AS move_due`
  );
  return res.rows[0];
};

const noteMove = (db: Pool | PoolClient, feedId: number, movedTo: string | null) =>
  db.query(
    `UPDATE feeds SET moved_to = $2::text, moved_since = CASE
       WHEN $2::text IS NULL THEN NULL
       WHEN moved_to = $2::text THEN moved_since
       ELSE now() END
     WHERE id = $1`,
    [feedId, movedTo]
  );

// The same for http and https, with and without "www.". The host alone does not
// tell the owner: some have a path for each user.
const withoutVariants = (url: string) =>
  new URL(url).href.replace(/^https?:\/\/(www\.)?/, "");

// Follows a permanent redirect that has worked for a day: `feed` was loaded
// from `url` and has just been stored.
const moveFeed = async (
  client: PoolClient,
  { id, url: oldUrl }: ClaimedFeed,
  url: string,
  feed: Feed
) => {
  const existing = await client.query(
    "SELECT 1 FROM feeds WHERE md5(url) = md5($1)",
    [url]
  );
  if (!existing.rowCount && withoutVariants(url) === withoutVariants(oldUrl)) {
    await client.query("UPDATE channels SET url = $2 WHERE feed_id = $1", [id, url]);
    await client.query(
      "UPDATE feeds SET url = $2, moved_to = NULL, moved_since = NULL WHERE id = $1",
      [id, url]
    );
    return;
  }

  // Another address, or a feed we know: only subscriptions and states go over. The
  // old articles must not, or any feed could plant articles in another one by
  // redirecting to it. Saved ones stay behind on the old feed, which is kept.
  const res = await client.query<{ id: number }>(
    `INSERT INTO feeds (url) VALUES ($1)
     ON CONFLICT (md5(url)) DO UPDATE SET url = excluded.url RETURNING id`,
    [url]
  );
  const newId = res.rows[0].id;
  await storeFeed(client, newId, feed);

  // Who follows both keeps the subscription to the new address, under the name
  // they had for the old one unless they renamed the new one.
  await client.query(
    `UPDATE channels AS kept SET name = old.name
     FROM channels AS old, feeds AS new_feed
     WHERE kept.feed_id = $2 AND old.feed_id = $1 AND kept.user_id = old.user_id
       AND new_feed.id = $2 AND kept.name = left(new_feed.title, 200)`,
    [id, newId]
  );
  await client.query(
    `UPDATE channels AS kept SET folder_id = old.folder_id FROM channels AS old
     WHERE kept.feed_id = $2 AND old.feed_id = $1 AND kept.user_id = old.user_id
       AND kept.folder_id IS NULL`,
    [id, newId]
  );
  await client.query(
    `UPDATE mutes SET channel_id = kept.id FROM channels AS old, channels AS kept
     WHERE mutes.channel_id = old.id AND old.feed_id = $1
       AND kept.feed_id = $2 AND kept.user_id = old.user_id
       AND NOT EXISTS (
         SELECT 1 FROM mutes AS same
         WHERE same.channel_id = kept.id AND lower(same.word) = lower(mutes.word)
       )`,
    [id, newId]
  );
  await client.query(
    `DELETE FROM channels AS old USING channels AS kept
     WHERE old.feed_id = $1 AND kept.feed_id = $2 AND kept.user_id = old.user_id`,
    [id, newId]
  );
  // The same articles by id, else by a link that only one has, together with
  // the title and date: another article may link to the same page. The old feed
  // has some twice if ids changed, since it was loaded from here for a day.
  const pairs = await client.query<{ old_id: number; new_id: number }>(
    `WITH same_guid AS (
       SELECT old.id AS old_id, new.id AS new_id FROM items AS old
       JOIN items AS new ON new.feed_id = $2 AND md5(new.guid) = md5(old.guid)
       WHERE old.feed_id = $1
     ), linked AS (
       SELECT feed_id, link, min(id) AS id FROM items
       WHERE feed_id IN ($1, $2) AND link <> ''
         AND id NOT IN (SELECT old_id FROM same_guid)
       GROUP BY feed_id, link HAVING count(*) = 1
     )
     SELECT * FROM same_guid
     UNION ALL
     SELECT old.id, new.id
     FROM linked AS old_link JOIN linked AS new_link USING (link)
       JOIN items AS old ON old.id = old_link.id
       JOIN items AS new ON new.id = new_link.id
     WHERE old_link.feed_id = $1 AND new_link.feed_id = $2
       AND old.title = new.title AND old.published_at = new.published_at`,
    [id, newId]
  );
  const oldIds = pairs.rows.map((pair) => pair.old_id);
  // Unread articles get a row too, so that start_channels leaves them unread.
  await client.query(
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
    [id, oldIds, pairs.rows.map((pair) => pair.new_id)]
  );
  await client.query("DELETE FROM items WHERE id = ANY ($1::int[])", [oldIds]);

  // As for a new subscription, all but the newest of the others count as read.
  await client.query(
    "UPDATE channels SET feed_id = $2, url = $3, started = false WHERE feed_id = $1",
    [id, newId, url]
  );
  await client.query("SELECT start_channels($1)", [newId]);

  // Whoever subscribes to the old address later waits for a day again.
  await noteMove(client, id, null);
};

const refreshFeed = async (feed: ClaimedFeed) => {
  let retryAfter;
  try {
    // A move needs the articles, not a 304.
    const response = await fetchUrl(feed.url, {
      ...(!feed.move_due && feed.etag && { "if-none-match": feed.etag }),
      ...(!feed.move_due &&
        feed.last_modified && { "if-modified-since": feed.last_modified }),
    });
    if (response.status === 304) {
      await pool.query(
        `UPDATE feeds SET succeeded_at = now(), error = NULL, error_count = 0,
           next_fetch_at = now() + $2 * interval '1 ms' WHERE id = $1`,
        [feed.id, jitter(HOUR)]
      );
      // For subscriptions made while the feed was failing.
      await pool.query("SELECT start_channels($1)", [feed.id]);
      await noteMove(pool, feed.id, response.movedTo);
      return;
    }
    retryAfter = response.headers["retry-after"];
    const parsed = parseFeed(response);
    await transaction(async (client) => {
      await storeFeed(client, feed.id, parsed);
      await noteMove(client, feed.id, response.movedTo);
      if (
        feed.move_due &&
        feed.moved_to &&
        feed.moved_to === response.movedTo &&
        !(await isDatabaseFull(client)) // else the new feed would stay empty
      ) {
        await moveFeed(client, feed, feed.moved_to, parsed);
      }
    });
  } catch (error) {
    if (!(error instanceof LoadError)) {
      console.error("Failed to refresh feed", feed.id, error);
    }
    // Unless someone added the feed in the meantime, which loaded it.
    await pool.query(
      `UPDATE feeds SET error = $2, error_count = $3, moved_to = NULL, moved_since = NULL,
         next_fetch_at = now() + $4 * interval '1 ms'
       WHERE id = $1 AND (succeeded_at IS NULL OR succeeded_at < fetched_at)`,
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
  void indexItems();
};

// Keeps addresses and old sign-ins no longer than needed, as /privacy promises.
const purgeExpired = async () => {
  await pool.query("DELETE FROM rate_limits WHERE resets_at <= now()");
  await pool.query("DELETE FROM otp_cooldown WHERE sent_at < now() - interval '60 seconds'");
  await pool.query('DELETE FROM session WHERE "expiresAt" < now()');
  await pool.query('DELETE FROM verification WHERE "expiresAt" < now()');
};

const tick = async () => {
  try {
    await pool.query(
      `INSERT INTO heartbeat DEFAULT VALUES
       ON CONFLICT (id) DO UPDATE SET beat_at = now()`
    );
    // Checked again once locked: someone may have just saved an article.
    const unused = `NOT EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
       AND NOT EXISTS (
         SELECT 1 FROM items JOIN item_states ON item_id = items.id
         WHERE items.feed_id = feeds.id AND saved_at IS NOT NULL
       )`;
    await transaction(async (client) => {
      const res = await client.query<{ id: number }>(
        `SELECT id FROM feeds WHERE ${unused} FOR UPDATE SKIP LOCKED`
      );
      await client.query(`DELETE FROM feeds WHERE id = ANY ($1) AND ${unused}`, [
        res.rows.map((feed) => feed.id),
      ]);
    });
    await purgeExpired();
    if (await isDatabaseFull()) {
      console.error("Database larger than MAX_DATABASE_MB: no new articles are stored");
    }
  } catch (error) {
    console.error("Refresh loop failed", error);
  }
  void refreshDue();
};

export const startRefreshLoop = () => {
  setInterval(tick, 60_000);
  void tick();
};
