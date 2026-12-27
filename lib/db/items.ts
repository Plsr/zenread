import { ACCESSIBLE } from "./accessible";
import type { List } from "@/lib/list";
import type { Executor } from "./client";
import { roomToSave, SAVED_SIZE, savingRoom, SIZE } from "./storage";

type ListItem = {
  id: number;
  channel_id: number;
  title: string; // may be empty
  excerpt: string; // plain text
  published_at: Date | null;
  read: boolean;
  sort: number; // the date it is sorted by, in microseconds
};

type SavedItem = Omit<ListItem, "channel_id" | "read" | "sort"> & {
  name: string | null; // of the feed
  url: string; // of the feed
};

export type StoredItem = Omit<ListItem, "channel_id" | "excerpt" | "sort"> & {
  link: string; // may be empty
  base_url: string; // of the feed, for articles without a link
  content: string | null; // unsafe HTML, null if too long to show
  saved: boolean;
  channel_id: number | null; // null if the user no longer follows the feed
  name: string | null; // of the feed
  url: string; // of the feed
};

export type NewItem = {
  guid: string;
  title: string;
  link: string;
  excerpt: string;
  content: string | null;
  date: Date | null;
};

// The one condition that says which articles a list of followed feeds has.
const IN_LIST = `channels.user_id = $1
  AND ($2::int IS NULL OR channels.id = $2)
  AND ($3::int IS NULL OR folder_id = $3)
  AND (in_all OR $2 IS NOT NULL OR $3 IS NOT NULL)`;

// Articles a feed hides for their age. Any row in item_states prevents it: the
// article was read, saved, or marked as unread on purpose.
const OLD = `(hide_after_days IS NOT NULL AND item_states.item_id IS NULL
  AND sort_at < now() - hide_after_days * interval '1 day')`;

// Articles with a muted word, read or not, unless saved. Pass the parameter that
// holds the ids from mutes.mutedIds.
const muted = (ids: string) => `(saved_at IS NULL AND items.id = ANY (${ids}::int[]))`;

export const hidden = (ids: string) => `(${OLD} OR ${muted(ids)})`;

// Of all extracted texts of a feed, whose pages may be made up just to fill the disk.
const MAX_FULL_TEXTS = 5_000_000; // bytes

type FullText = {
  link: string; // may be empty
  content: string | null; // from the feed
  full_html: string | null; // unsafe HTML, null if nobody has asked for it yet
  full_base_url: string;
  full_fetched_at: Date;
};

// What a phone app asks for: a feed, a folder by its name, all followed feeds,
// or one of two states
export type Stream =
  | { channelId: number }
  | { folderName: string }
  | "followed"
  | "read"
  | "saved";

type ReaderItem = {
  id: number;
  title: string; // may be empty
  link: string; // may be empty
  content: string | null; // unsafe HTML, null if too long to show
  sort_at: Date;
  read: boolean;
  saved: boolean;
  channel_id: number | null; // null if the user no longer follows the feed
  name: string | null; // of the feed
  url: string; // of the feed
  base_url: string; // of the feed, for articles without a link
};

const IN_STREAM = {
  followed: "channels.id IS NOT NULL",
  read: "channels.id IS NOT NULL AND read_at IS NOT NULL",
  saved: "saved_at IS NOT NULL",
};

export const items = (sql: Executor) => ({
  // Newest first, by a date that is never missing or in the future (sort_at).
  // Pass the last article shown to get the ones after it.
  list: async (
    userId: string,
    { channelId, folderId, showHidden }: List,
    unreadOnly: boolean,
    mutedIds: number[],
    limit: number,
    after?: { id: number; sort: number }
  ) => {
    const res = await sql.query<ListItem>(
      `SELECT items.id, channels.id AS channel_id, title, excerpt, published_at,
         read_at IS NOT NULL AS read,
         (extract(epoch FROM sort_at) * 1000000)::float8 AS sort
       FROM items JOIN channels USING (feed_id)
         LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
       WHERE ${IN_LIST}
         AND (NOT $4 OR read_at IS NULL)
         AND ($8 OR NOT ${hidden("$9")})
         AND ($5::bigint IS NULL OR
           (sort_at, items.id) < ('epoch'::timestamptz + $5 * interval '1 microsecond', $6::int))
       ORDER BY sort_at DESC, items.id DESC LIMIT $7`,
      [
        userId,
        channelId,
        folderId,
        unreadOnly,
        after?.sort,
        after?.id,
        limit,
        showHidden,
        mutedIds,
      ]
    );
    return res.rows;
  },

  // The highest article id of each subscription in the list, whether anything in
  // the list is unread, and how many articles are hidden, counting only those
  // that showing them would add.
  newest: async (
    userId: string,
    { channelId, folderId, showHidden }: List,
    unreadOnly: boolean,
    mutedIds: number[]
  ) => {
    const res = await sql.query<{
      id: number;
      newest: number;
      unread: boolean;
      old: number;
      muted: number;
    }>(
      `SELECT id, max(item_id) AS newest,
         bool_or(unread AND ($4 OR NOT (old OR muted))) AS unread,
         count(*) FILTER (WHERE old AND NOT muted AND (unread OR NOT $5))::int AS old,
         count(*) FILTER (WHERE muted AND (unread OR NOT $5))::int AS muted
       FROM (
         SELECT channels.id, items.id AS item_id, read_at IS NULL AS unread,
           ${OLD} AS old, ${muted("$6")} AS muted
         FROM items JOIN channels USING (feed_id)
           LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
         WHERE ${IN_LIST}
         OFFSET 0 -- so that each condition is evaluated once
       ) AS list GROUP BY id`,
      [userId, channelId, folderId, showHidden, unreadOnly, mutedIds]
    );
    return res.rows;
  },

  // Ids for phone apps, newest arrival first, from below `before`. Paging by id
  // stays correct while articles arrive or are marked read between two pages.
  // Hidden articles are left out as on the web, but feeds outside "All" are not:
  // apps take what is missing for read.
  listIds: async (
    userId: string,
    stream: Stream,
    options: { unreadOnly: boolean; since: number; before: number; limit: number },
    mutedIds: number[]
  ) => {
    const [inStream, value] =
      typeof stream === "string"
        ? [IN_STREAM[stream]]
        : "channelId" in stream
          ? ["channels.id = $6", stream.channelId]
          : [
              "channels.folder_id = (SELECT id FROM folders WHERE user_id = $1 AND name = $6)",
              stream.folderName,
            ];
    const res = await sql.query<{ id: number }>(
      `SELECT items.id FROM ${ACCESSIBLE} AND ${inStream} AND NOT ${hidden("$5")}
         ${options.unreadOnly ? "AND read_at IS NULL" : ""}
         AND items.id < $2 AND items.created_at >= to_timestamp($3)
       ORDER BY items.id DESC LIMIT $4`,
      [
        userId,
        options.before,
        options.since,
        options.limit,
        mutedIds,
        ...(value === undefined ? [] : [value]),
      ]
    );
    return res.rows.map(({ id }) => id);
  },

  // Leaves out the older ones after `maxBytes` of articles.
  listByIds: async (userId: string, ids: number[], maxBytes: number) => {
    const res = await sql.query<ReaderItem>(
      `SELECT items.id, items.title, link, content, sort_at,
         read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
         channels.id AS channel_id, feeds.url, base_url,
         coalesce(nullif(channels.name, ''), nullif(feeds.title, '')) AS name
       FROM ${ACCESSIBLE} AND items.id IN (
         SELECT id FROM (
           SELECT id, sum(bytes) OVER (ORDER BY id DESC) - bytes AS bytes_before
           FROM items, coalesce(octet_length(content), 0) AS bytes
           WHERE id = ANY ($2::int[])
         ) AS sized
         WHERE bytes_before < $3
       )
       ORDER BY items.id DESC`,
      [userId, ids, maxBytes]
    );
    return res.rows;
  },

  // Newest saved first, also those of feeds the user no longer follows.
  listSaved: async (userId: string) => {
    const res = await sql.query<SavedItem>(
      `SELECT items.id, items.title, excerpt, published_at,
         coalesce(channels.name, feeds.title) AS name, feeds.url
       FROM item_states JOIN items ON items.id = item_id
         JOIN feeds ON feeds.id = items.feed_id
         LEFT JOIN channels ON channels.feed_id = feeds.id AND channels.user_id = $1
       WHERE item_states.user_id = $1 AND saved_at IS NOT NULL
       ORDER BY saved_at DESC, items.id DESC`,
      [userId]
    );
    return res.rows;
  },

  find: async (userId: string, itemId: number) => {
    const res = await sql.query<StoredItem>(
      `SELECT items.id, items.title, link, content, published_at, base_url,
         read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
         channels.id AS channel_id, coalesce(channels.name, feeds.title) AS name, feeds.url
       FROM ${ACCESSIBLE} AND items.id = $2`,
      [userId, itemId]
    );
    return res.rows[0] as StoredItem | undefined;
  },

  findFullText: async (userId: string, itemId: number) => {
    const res = await sql.query<FullText>(
      `SELECT link, content, full_html, full_base_url, full_fetched_at
       FROM ${ACCESSIBLE} AND items.id = $2`,
      [userId, itemId]
    );
    return res.rows[0] as FullText | undefined;
  },

  // Changes nothing if the feed, or everyone who saved the article, has no room.
  setFullText: async (itemId: number, html: string, baseUrl: string) => {
    await sql.query(
      `UPDATE items SET full_html = $2, full_base_url = $3, full_fetched_at = now(),
         search_text = NULL
       WHERE id = $1 AND $4 >= octet_length($2) + (
         SELECT coalesce(sum(octet_length(full_html)), 0) FROM items AS others
         WHERE others.feed_id = items.feed_id
       ) AND (
         NOT EXISTS (SELECT 1 FROM item_states WHERE item_id = $1 AND saved_at IS NOT NULL)
         OR EXISTS (
           SELECT 1 FROM item_states AS saver WHERE item_id = $1 AND saved_at IS NOT NULL
             AND ${roomToSave("saver.user_id", "octet_length($2)")}
         )
       )`,
      [itemId, html, baseUrl, MAX_FULL_TEXTS]
    );
  },

  // The BBC counts edits in its ids ("...#1", "...#2"). A new number continues
  // the stored article if the link and the date are the same too. The date tells
  // edits from a page whose separate entries are numbered the same way.
  renumber: async (feedId: number, items: NewItem[]) => {
    await sql.query(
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
      [
        feedId,
        items.map((item) => item.guid),
        items.map((item) => item.link),
        items.map((item) => item.date),
      ]
    );
  },

  // Bottom up, so articles without a date keep the feed's order by id.
  upsert: async (feedId: number, items: NewItem[]) => {
    await sql.query(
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
        items.map((item) => item.guid),
        items.map((item) => item.title),
        items.map((item) => item.link),
        items.map((item) => item.excerpt),
        items.map((item) => item.content),
        items.map((item) => item.date),
      ]
    );
  },

  // Notes which articles left the feed, and which are back: `listed` are those
  // it has now.
  markLeft: async (feedId: number, listed: string[]) => {
    await sql.query(
      `UPDATE items SET left_at = CASE WHEN left_at IS NULL THEN now() END
       WHERE feed_id = $1 AND (left_at IS NULL) <> (guid = ANY ($2::text[]))`,
      [feedId, listed]
    );
  },

  sizes: async (feedId: number, guids: string[]) => {
    const res = await sql.query<{ guid: string; size: number }>(
      `SELECT guid, ${SIZE} AS size FROM items WHERE feed_id = $1 AND guid = ANY ($2::text[])`,
      [feedId, guids]
    );
    return new Map(res.rows.map((row) => [row.guid, row.size]));
  },

  // A saved article may grow only if someone who saved it has room, or a feed
  // could get around that limit with updates. Returns those that may not.
  // Adds up the saved articles of each saver once, not once per article.
  frozen: async (feedId: number, guids: string[], sizes: number[]) => {
    const frozen = await sql.query<{ guid: string }>(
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
      [feedId, guids, sizes]
    );
    return new Set(frozen.rows.map((row) => row.guid));
  },

  // Those of these articles of followed feeds that the user has not saved, newest
  // first, and how many bytes they can still save. Lock the user first, so that
  // parallel requests cannot exceed the limit.
  sizesToSave: async (userId: string, itemIds: number[]) => {
    const res = await sql.query<{ id: number; size: number; room: number }>(
      `SELECT id, ${SAVED_SIZE} AS size, room
       FROM items, (SELECT ${savingRoom("$1")}::float8 AS room) AS saved
       WHERE id = ANY ($2::int[])
         AND feed_id IN (SELECT feed_id FROM channels WHERE user_id = $1)
         AND NOT EXISTS (SELECT 1 FROM item_states
           WHERE item_id = items.id AND user_id = $1 AND saved_at IS NOT NULL)
       ORDER BY id DESC`,
      [userId, itemIds]
    );
    return res.rows;
  },

  // Deletes the articles that left the feed first until the others, without
  // saved ones, take at most `bytes`.
  makeRoom: async (feedId: number, bytes: number) => {
    await sql.query(
      `DELETE FROM items USING (
         SELECT id, sum(${SIZE}) OVER (ORDER BY left_at DESC, sort_at DESC, id DESC) AS total
         FROM items WHERE feed_id = $1 AND left_at IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM item_states WHERE item_id = items.id AND saved_at IS NOT NULL
           )
       ) AS gone
       WHERE items.id = gone.id AND total > $2`,
      [feedId, bytes]
    );
  },

  // Counts from when an article left, not from its date: after one faulty
  // response an old one would be deleted, and come back as unread.
  removeOld: async (feedId: number) => {
    await sql.query(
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
  },

  // The same articles by id, else by a link that only one has, together with
  // the title and date: another article may link to the same page. The old feed
  // has some twice if ids changed, since it was loaded from here for a day.
  match: async (oldFeedId: number, newFeedId: number) => {
    const pairs = await sql.query<{ old_id: number; new_id: number }>(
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
      [oldFeedId, newFeedId]
    );
    return pairs.rows;
  },

  remove: async (ids: number[]) => {
    await sql.query("DELETE FROM items WHERE id = ANY ($1::int[])", [ids]);
  },
});
