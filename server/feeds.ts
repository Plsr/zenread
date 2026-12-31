import "server-only";
import { setTimeout } from "node:timers/promises";
import { UserError } from "@/lib/errors";
import { isSameAddress } from "@/lib/feeds/discover";
import { type Feed, parseFeed } from "@/lib/feeds/feed";
import { fitting, MAX_FEED_BYTES } from "@/lib/feeds/fitting";
import { itemGuids } from "@/lib/feeds/itemGuids";
import { htmlToText, MAX_LENGTH } from "@/lib/feeds/sanitize";
import { HOUR, jitter, retryDelay } from "@/lib/feeds/schedule";
import { fetchUrl, type Response } from "@/lib/web/fetchUrl";
import { savingRoom, SIZE } from "./access";
import { fragment, isDatabaseFull, type Sql, sql, transaction, only } from "./db";
import { indexItems } from "./search";

type StoredItem = {
  guid: string;
  title: string;
  link: string;
  excerpt: string;
  content: string | null; // null if too long to show
  date: Date | null;
};

// Marks all but the newest articles as read for new subscriptions.
const startChannels = (sql: Sql, feedId: number) => sql`SELECT start_channels(${feedId})`;

const toStored = (feed: Feed): StoredItem[] => {
  const guids = itemGuids(feed.items);
  const items = feed.items.map((item, i) => ({
    guid: guids[i] ?? "",
    title: item.title,
    link: item.link,
    excerpt: htmlToText(item.summary).slice(0, 300),
    content: item.content.length > MAX_LENGTH ? null : item.content,
    date: item.date,
  }));
  // The first of equal ones wins; one statement cannot update a row twice.
  const first = new Map(items.toReversed().map((item) => [item.guid, item]));
  return items.filter((item) => first.get(item.guid) === item);
};

const sizeOf = ({ guid, title, link, excerpt, content }: StoredItem) =>
  [guid, title, link, excerpt, content ?? ""].reduce(
    (sum, text) => sum + Buffer.byteLength(text),
    0
  );

// The BBC counts edits in its ids ("...#1", "...#2"). A new number continues the
// stored article if the link and the date are the same too. The date tells
// edits from a page whose separate entries are numbered the same way.
const renumber = (sql: Sql, feedId: number, items: StoredItem[]) => {
  const guids = items.map((item) => item.guid);
  return sql`
    UPDATE items SET guid = renamed.guid
    FROM (
      SELECT DISTINCT ON (stem) old.id, new.guid
      FROM (
        SELECT *, regexp_replace(guid, '#[0-9]+$', '') AS stem
        FROM unnest(${guids}::text[], ${items.map((item) => item.link)}::text[],
          ${items.map((item) => item.date)}::timestamptz[]) AS t (guid, link, published_at)
      ) AS new
      JOIN items AS old ON old.feed_id = ${feedId} AND old.link = new.link
        AND old.published_at = new.published_at
        AND regexp_replace(old.guid, '#[0-9]+$', '') = stem
      WHERE old.guid <> ALL (${guids}::text[]) AND NOT EXISTS (
        SELECT 1 FROM items WHERE feed_id = ${feedId} AND md5(guid) = md5(new.guid)
      )
      ORDER BY stem, old.id DESC
    ) AS renamed
    WHERE items.id = renamed.id`;
};

// A saved article may grow only if someone who saved it has room, or a feed could
// get around that limit with updates. Returns those that may not. Adds up the
// saved articles of each saver once, not once per article.
const findFrozen = async (sql: Sql, feedId: number, guids: string[], sizes: number[]) => {
  const frozen = await sql<{ guid: string }>`
    WITH grown AS MATERIALIZED (
      SELECT items.id, items.guid FROM unnest(${guids}::text[], ${sizes}::int[]) AS new (key, size)
        JOIN items ON feed_id = ${feedId} AND md5(items.guid) = md5(key)
      WHERE size > ${SIZE}
    ), saved AS MATERIALIZED (
      SELECT item_id, user_id FROM grown JOIN item_states ON item_id = id AND saved_at IS NOT NULL
    ), with_room AS MATERIALIZED (
      SELECT user_id FROM (SELECT DISTINCT user_id FROM saved) AS saver
      WHERE ${savingRoom(fragment`saver.user_id`)} >= 0
    )
    SELECT guid FROM grown
    WHERE id IN (SELECT item_id FROM saved)
      AND id NOT IN (SELECT item_id FROM saved JOIN with_room USING (user_id))`;
  return new Set(frozen.map(({ guid }) => guid));
};

// Bottom up, so articles without a date keep the feed's order by id.
const upsert = (sql: Sql, feedId: number, items: StoredItem[]) => sql`
  INSERT INTO items (feed_id, guid, title, link, excerpt, content, published_at)
  SELECT ${feedId}, guid, title, link, excerpt, content, published_at
  FROM unnest(
    ${items.map((item) => item.guid)}::text[], ${items.map((item) => item.title)}::text[],
    ${items.map((item) => item.link)}::text[], ${items.map((item) => item.excerpt)}::text[],
    ${items.map((item) => item.content)}::text[], ${items.map((item) => item.date)}::timestamptz[]
  ) WITH ORDINALITY AS t (guid, title, link, excerpt, content, published_at, position)
  ORDER BY position DESC
  ON CONFLICT (feed_id, md5(guid)) DO UPDATE SET
    title = excluded.title, link = excluded.link, excerpt = excluded.excerpt,
    content = excluded.content, published_at = excluded.published_at,
    search_text = NULL
  WHERE (items.title, items.link, items.excerpt, items.content, items.published_at)
    IS DISTINCT FROM
    (excluded.title, excluded.link, excluded.excerpt, excluded.content, excluded.published_at)`;

const NOT_SAVED = fragment`NOT EXISTS (
  SELECT 1 FROM item_states WHERE item_id = items.id AND saved_at IS NOT NULL)`;

// Deletes the articles that left the feed first until the others, without saved
// ones, take at most `bytes`.
const makeRoom = (sql: Sql, feedId: number, bytes: number) => sql`
  DELETE FROM items USING (
    SELECT id, sum(${SIZE}) OVER (ORDER BY left_at DESC, sort_at DESC, id DESC) AS total
    FROM items WHERE feed_id = ${feedId} AND left_at IS NOT NULL AND ${NOT_SAVED}
  ) AS gone
  WHERE items.id = gone.id AND total > ${bytes}`;

// Counts from when an article left, not from its date: after one faulty response
// an old one would be deleted, and come back as unread.
const removeOld = (sql: Sql, feedId: number) => sql`
  DELETE FROM items USING (
    SELECT id, row_number() OVER (ORDER BY left_at DESC NULLS FIRST, sort_at DESC, id DESC) AS rank
    FROM items WHERE feed_id = ${feedId}
  ) AS ranked
  WHERE items.id = ranked.id AND left_at IS NOT NULL
    AND (rank > 1000 OR (rank > 100 AND left_at < now() - interval '90 days'))
    AND ${NOT_SAVED}`;

// Saves the articles, as far as there is room, and marks the feed as fetched.
// Needs a transaction.
export const storeFeed = async (sql: Sql, feedId: number, feed: Feed) => {
  // Channels are locked before feeds, and startChannels needs them below.
  await sql`LOCK TABLE channels IN ROW EXCLUSIVE MODE`;

  // Early, because it also locks the feed against a parallel store.
  const { title, etag, lastModified, url, siteUrl } = feed;
  await sql`
    UPDATE feeds SET title = ${title}, etag = ${etag}, last_modified = ${lastModified},
      fetched_at = now(), succeeded_at = now(), error = NULL, error_count = 0,
      next_fetch_at = now() + ${jitter(HOUR)} * interval '1 ms', base_url = ${url},
      -- Another site has another icon.
      icon_fetch_at = CASE WHEN site_url IS DISTINCT FROM ${siteUrl} THEN now() ELSE icon_fetch_at END,
      icon = CASE WHEN site_url = ${siteUrl} THEN icon END,
      icon_type = CASE WHEN site_url = ${siteUrl} THEN icon_type END,
      icon_version = CASE WHEN site_url = ${siteUrl} THEN icon_version END,
      site_url = ${siteUrl}
    WHERE id = ${feedId}`;

  const items = toStored(feed);
  const guids = items.map((item) => item.guid);
  await renumber(sql, feedId, items);
  // Notes which articles left the feed, and which are back.
  await sql`
    UPDATE items SET left_at = CASE WHEN left_at IS NULL THEN now() END
    WHERE feed_id = ${feedId} AND (left_at IS NULL) <> (guid = ANY (${guids}::text[]))`;

  const isFull = await isDatabaseFull(sql);
  const rows = await sql<{ guid: string; size: number }>`
    SELECT guid, ${SIZE} AS size FROM items
    WHERE feed_id = ${feedId} AND guid = ANY (${guids}::text[])`;
  const stored = new Map(rows.map((row) => [row.guid, row.size]));
  const sizes = items.map(sizeOf);
  const fits = fitting(
    sizes,
    guids.map((guid) => stored.get(guid) ?? -1),
    isFull ? -1 : MAX_FEED_BYTES
  );
  // What is left out must not push older articles out of the way.
  const size = guids.reduce(
    (sum, guid, i) => sum + ((fits[i] ? sizes[i] : stored.get(guid)) ?? 0),
    0
  );
  // The old version of these stays.
  const frozen = await findFrozen(sql, feedId, guids, sizes);
  const kept = items.filter((item, i) => fits[i] && !frozen.has(item.guid));

  await makeRoom(sql, feedId, MAX_FEED_BYTES - size);
  await upsert(sql, feedId, kept);
  await removeOld(sql, feedId);
  await startChannels(sql, feedId);

  const reason = isFull
    ? "zenread has run out of space"
    : "This feed is larger than the 5 MB zenread stores of it";
  // Forgets the ETag unless complete: then the feed sends everything again, and
  // what was left out gets another chance.
  const isComplete = kept.length === items.length;
  await sql`
    UPDATE feeds SET left_out = ${fits.includes(false) ? reason : null}::text,
      etag = CASE WHEN ${isComplete} THEN etag END,
      last_modified = CASE WHEN ${isComplete} THEN last_modified END
    WHERE id = ${feedId}`;
};

type ClaimedFeed = {
  id: number;
  url: string;
  etag: string | null;
  last_modified: string | null;
  error_count: number;
  moved_to: string | null;
  move_due: boolean;
};

// Where permanent redirects lead. Keeps the time if that did not change.
const setMovedTo = (sql: Sql, feedId: number, movedTo: string | null) => sql`
  UPDATE feeds SET moved_to = ${movedTo}::text, moved_since = CASE
    WHEN ${movedTo}::text IS NULL THEN NULL
    WHEN moved_to = ${movedTo}::text THEN moved_since
    ELSE now() END
  WHERE id = ${feedId}`;

// The same articles by id, else by a link that only one has, together with the
// title and date: another article may link to the same page. The old feed has
// some twice if ids changed, since it was loaded from here for a day.
const matchItems = (sql: Sql, oldId: number, newId: number) => sql<{
  old_id: number;
  new_id: number;
}>`
  WITH same_guid AS (
    SELECT old.id AS old_id, new.id AS new_id FROM items AS old
    JOIN items AS new ON new.feed_id = ${newId} AND md5(new.guid) = md5(old.guid)
    WHERE old.feed_id = ${oldId}
  ), linked AS (
    SELECT feed_id, link, min(id) AS id FROM items
    WHERE feed_id IN (${oldId}, ${newId}) AND link <> ''
      AND id NOT IN (SELECT old_id FROM same_guid)
    GROUP BY feed_id, link HAVING count(*) = 1
  )
  SELECT * FROM same_guid
  UNION ALL
  SELECT old.id, new.id
  FROM linked AS old_link JOIN linked AS new_link USING (link)
    JOIN items AS old ON old.id = old_link.id
    JOIN items AS new ON new.id = new_link.id
  WHERE old_link.feed_id = ${oldId} AND new_link.feed_id = ${newId}
    AND old.title = new.title AND old.published_at = new.published_at`;

// Follows a permanent redirect that has worked for a day: `feed` was loaded from
// `url` and has just been stored under the old address.
const moveFeed = async (sql: Sql, old: ClaimedFeed, url: string, feed: Feed) => {
  const existing = await sql`SELECT 1 FROM feeds WHERE md5(url) = md5(${url})`;
  if (existing.length === 0 && isSameAddress(url, old.url)) {
    await sql`UPDATE channels SET url = ${url} WHERE feed_id = ${old.id}`;
    await sql`
      UPDATE feeds SET url = ${url}, moved_to = NULL, moved_since = NULL WHERE id = ${old.id}`;
    return;
  }

  // Another address, or a feed we know: only subscriptions and states go over. The
  // old articles must not, or any feed could plant articles in another one by
  // redirecting to it. Saved ones stay behind on the old feed, which is kept.
  const { id: newId } = only(
    await sql<{ id: number }>`
      INSERT INTO feeds (url) VALUES (${url})
      ON CONFLICT (md5(url)) DO UPDATE SET url = excluded.url RETURNING id`
  );
  await storeFeed(sql, newId, feed);

  // Who follows both keeps the subscription to the new address, with the folder and
  // muted words of the old one, and its name unless they renamed the new one.
  const both = fragment`old.feed_id = ${old.id} AND kept.feed_id = ${newId}
    AND kept.user_id = old.user_id`;
  await sql`
    UPDATE channels AS kept SET folder_id = coalesce(kept.folder_id, old.folder_id),
      name = CASE WHEN kept.name = left(new_feed.title, 200) THEN old.name ELSE kept.name END
    FROM channels AS old, feeds AS new_feed WHERE ${both} AND new_feed.id = ${newId}`;
  await sql`
    UPDATE mutes SET channel_id = kept.id FROM channels AS old, channels AS kept
    WHERE mutes.channel_id = old.id AND ${both} AND NOT EXISTS (
      SELECT 1 FROM mutes AS same
      WHERE same.channel_id = kept.id AND lower(same.word) = lower(mutes.word)
    )`;
  await sql`DELETE FROM channels AS old USING channels AS kept WHERE ${both}`;

  const pairs = await matchItems(sql, old.id, newId);
  const oldIds = pairs.map((pair) => pair.old_id);
  const moved = fragment`unnest(${oldIds}::int[], ${pairs.map((pair) => pair.new_id)}::int[])
    AS pairs (old_id, new_id)`;
  // Unread articles get a row too, so that start_channels leaves them unread.
  await sql`
    INSERT INTO item_states (user_id, item_id, read_at, saved_at)
    SELECT user_id, new_id, max(read_at), max(saved_at)
    FROM (
      SELECT user_id, new_id, read_at, saved_at
      FROM item_states JOIN ${moved} ON item_id = old_id
      UNION ALL
      SELECT user_id, new_id, NULL, NULL FROM channels, ${moved} WHERE feed_id = ${old.id}
    ) AS states
    GROUP BY user_id, new_id
    ON CONFLICT (user_id, item_id) DO UPDATE SET
      read_at = coalesce(item_states.read_at, excluded.read_at),
      saved_at = coalesce(item_states.saved_at, excluded.saved_at)`;
  await sql`UPDATE highlights SET item_id = new_id FROM ${moved} WHERE item_id = old_id`;
  await sql`DELETE FROM items WHERE id = ANY (${oldIds}::int[])`;

  // As for a new subscription, all but the newest of the others count as read.
  await sql`
    UPDATE channels SET feed_id = ${newId}, url = ${url}, started = false
    WHERE feed_id = ${old.id}`;
  await startChannels(sql, newId);

  // Whoever subscribes to the old address later waits for a day again.
  await setMovedTo(sql, old.id, null);
};

// Without the headers for a move, which needs the articles, not a 304
const fetchFeed = ({ url, etag, last_modified: modified, move_due: isDue }: ClaimedFeed) =>
  fetchUrl(url, {
    ...(etag && !isDue && { "if-none-match": etag }),
    ...(modified && !isDue && { "if-modified-since": modified }),
  });

const storeResponse = async (claimed: ClaimedFeed, response: Response) => {
  const { id, moved_to: target } = claimed;
  const { movedTo } = response;
  if (response.status === 304) {
    await sql`
      UPDATE feeds SET succeeded_at = now(), error = NULL, error_count = 0,
        next_fetch_at = now() + ${jitter(HOUR)} * interval '1 ms' WHERE id = ${id}`;
    await startChannels(sql, id); // for subscriptions made while the feed was failing
    await setMovedTo(sql, id, movedTo);
    return;
  }

  const feed = parseFeed(response);
  await transaction(async (sql) => {
    await storeFeed(sql, id, feed);
    await setMovedTo(sql, id, movedTo);
    const isMoving = claimed.move_due && target && target === movedTo;
    // In a full database the new feed would stay empty.
    if (isMoving && !(await isDatabaseFull(sql))) await moveFeed(sql, claimed, target, feed);
  });
};

const refreshFeed = async (feed: ClaimedFeed) => {
  let response: Response | undefined;
  try {
    response = await fetchFeed(feed);
    await storeResponse(feed, response);
  } catch (error) {
    const isExpected = error instanceof UserError;
    if (!isExpected) console.error("Failed to refresh feed", feed.id, error);
    const errorCount = feed.error_count + 1;
    const delay = jitter(retryDelay(errorCount, response?.headers["retry-after"]));
    // Unless someone added the feed in the meantime, which loaded it
    await sql`
      UPDATE feeds SET error = ${isExpected ? error.message : "Could not read this feed"},
        error_count = ${errorCount}, moved_to = NULL, moved_since = NULL,
        next_fetch_at = now() + ${delay} * interval '1 ms'
      WHERE id = ${feed.id} AND (succeeded_at IS NULL OR succeeded_at < fetched_at)`;
  }
};

// Takes the next due feed. Moving next_fetch_at reserves it: no other process gets
// it, and if this one dies the feed is due again ten minutes later.
const claimFeed = async (): Promise<ClaimedFeed | undefined> => {
  const [feed] = await sql<ClaimedFeed>`
    UPDATE feeds SET fetched_at = now(), next_fetch_at = now() + interval '10 minutes'
    WHERE id = (
      SELECT id FROM feeds WHERE next_fetch_at <= now()
        AND EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
      ORDER BY next_fetch_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    -- Without the site's address the whole feed is needed, not a 304.
    RETURNING id, url, CASE WHEN site_url IS NOT NULL THEN etag END AS etag,
      CASE WHEN site_url IS NOT NULL THEN last_modified END AS last_modified, error_count, moved_to,
      coalesce(moved_since < now() - interval '24 hours', false) AS move_due`;
  return feed;
};

const WORKERS = 8; // fewer than the connections in the pool
const workers = new Set<Promise<void>>();

const work = async () => {
  for (let feed; (feed = await claimFeed()); ) await refreshFeed(feed);
};

// Fetches every due feed, a few at a time. Slow feeds hold up only their own
// worker, since a call while others are busy adds the missing workers.
export const refreshDue = async () => {
  while (workers.size < WORKERS) {
    const worker = work()
      .catch((error: unknown) => console.error("Refresh worker failed", error))
      .finally(() => workers.delete(worker));
    workers.add(worker);
  }
  await Promise.all(workers);
  void indexItems();
};

// Waits for due feeds, but not for the slowest servers. Returns whether all of
// them are done.
export const refreshDueBriefly = () =>
  Promise.race([refreshDue().then(() => true), setTimeout(10_000, false)]);

// Nobody follows it and nobody saved one of its articles.
const UNUSED = fragment`NOT EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
  AND NOT EXISTS (
    SELECT 1 FROM items JOIN item_states ON item_id = items.id
    WHERE items.feed_id = feeds.id AND saved_at IS NOT NULL
  )`;

export const removeUnusedFeeds = () =>
  transaction(async (sql) => {
    const unused = await sql<{ id: number }>`
      SELECT id FROM feeds WHERE ${UNUSED} FOR UPDATE SKIP LOCKED`;
    // Checked again once locked: someone may have just saved an article.
    await sql`DELETE FROM feeds WHERE id = ANY (${unused.map(({ id }) => id)}) AND ${UNUSED}`;
  });
