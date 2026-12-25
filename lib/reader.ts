import { setTimeout } from "node:timers/promises";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { ACCESSIBLE, hidden } from "./items";
import { getMuted } from "./mutes";
import { longId, parseItemId, ReaderError } from "./readerIds";
import { transaction, withoutRoom } from "./refresh";
import { sanitizeArticle } from "./sanitize";

// The parts of the Google Reader API that Newsboat and Capy Reader use, served
// by app/api/greader. Every function takes the user and only touches articles
// of feeds they follow, or that they saved.

const STATE = "user/-/state/com.google/";
const LABEL = "user/-/label/";
const MAX_IDS = 10_000;
const MAX_CONTENTS = 250;

// Sanitizing blocks the server, so one response stops after this many bytes of
// articles. Apps ask again for the ones that are missing.
const MAX_BYTES = 3_000_000;

const parseItemIds = (values: string[], max: number) => {
  if (values.length > max) throw new ReaderError(`More than ${max} items`);
  // Nothing has a higher id, and Postgres raises an error for them.
  return values.map(parseItemId).filter((id) => id < 2 ** 31);
};

// "user/<their id>/..." means the same as "user/-/...".
const state = (stream: string) =>
  /^user\/[^/]+\/state\/com\.google\/(.+)$/.exec(stream)?.[1];

// Postgres raises an error for NUL characters.
const folder = (stream: string) =>
  /^user\/[^/]+\/label\/([^\0]+)$/.exec(stream)?.[1];

const parseFeedId = (stream: string) => {
  const id = Number(/^feed\/(\d{1,10})$/.exec(stream)?.[1]);
  return id < 2 ** 31 ? id : undefined;
};

export const listSubscriptions = async (userId: string) => {
  const res = await pool.query<{
    id: number;
    url: string;
    title: string | null;
    folder: string | null;
  }>(
    `SELECT channels.id, channels.url, folders.name AS folder,
       coalesce(nullif(channels.name, ''), nullif(title, '')) AS title
     FROM channels JOIN feeds ON feeds.id = feed_id
       LEFT JOIN folders ON folders.id = folder_id
     WHERE channels.user_id = $1 ORDER BY channels.id`,
    [userId]
  );
  return res.rows.map(({ id, url, title, folder }) => ({
    id: `feed/${id}`,
    title: title ?? new URL(url).hostname,
    categories: folder === null ? [] : [{ id: LABEL + folder, label: folder }],
    url,
    htmlUrl: new URL(url).origin,
  }));
};

export const listTags = async (userId: string) => {
  const res = await pool.query<{ name: string }>(
    "SELECT name FROM folders WHERE user_id = $1 ORDER BY name",
    [userId]
  );
  return [
    { id: `${STATE}starred` },
    ...res.rows.map(({ name }) => ({ id: LABEL + name, type: "folder" })),
  ];
};

type StreamOptions = {
  stream: string;
  exclude?: string;
  since?: number; // seconds, by arrival
  after?: number; // the continuation: the last id of the page before
  limit?: number;
};

// Ids, newest arrival first. Paging by id stays correct while articles arrive
// or are marked read between two pages. Hidden articles are left out as on the
// web, but feeds outside "All" are not: apps take what is missing for read.
export const listItemIds = async (
  userId: string,
  { stream, exclude, since = 0, after = 2 ** 31 - 1, limit = 20 }: StreamOptions
) => {
  const feedId = parseFeedId(stream);
  const folderName = folder(stream);
  const kind = state(stream);
  const conditions: Record<string, string> = {
    "reading-list": "channels.id IS NOT NULL",
    read: "channels.id IS NOT NULL AND read_at IS NOT NULL",
    starred: "saved_at IS NOT NULL",
  };
  const condition =
    feedId !== undefined
      ? "channels.id = $6"
      : folderName
        ? "channels.folder_id = (SELECT id FROM folders WHERE user_id = $1 AND name = $6)"
        : kind && Object.hasOwn(conditions, kind) && conditions[kind];
  if (!condition) throw new ReaderError("Unknown stream");
  if (exclude && state(exclude) !== "read") throw new ReaderError("Unknown filter");

  const count = Math.min(Math.max(limit, 1), MAX_IDS);
  const res = await pool.query<{ id: number }>(
    `SELECT items.id FROM ${ACCESSIBLE} AND ${condition} AND NOT ${hidden("$5")}
       ${exclude ? "AND read_at IS NULL" : ""}
       AND items.id < $2 AND items.created_at >= to_timestamp($3)
     ORDER BY items.id DESC LIMIT $4`,
    [
      userId,
      Math.min(after, 2 ** 31 - 1),
      since,
      count + 1,
      await getMuted(userId),
      ...[feedId ?? folderName].filter((value) => value !== undefined),
    ]
  );
  const ids = res.rows.slice(0, count).map(({ id }) => id);
  return {
    ids,
    ...(res.rows.length > count && { continuation: String(ids.at(-1)) }),
  };
};

type ContentRow = {
  id: number;
  title: string;
  link: string;
  content: string | null;
  sort_at: Date;
  read: boolean;
  saved: boolean;
  channel_id: number | null;
  feed_url: string;
  base_url: string;
  feed_title: string | null;
};

const TOO_LONG = "<p>This article is too long to show here. Open the original to read it.</p>";

// Sanitizing blocks the server for everyone. So articles wait for each other,
// and other requests regularly get as much time as they took.
let busy = 0;
let turn: Promise<unknown> = Promise.resolve();

const sanitizeInTurn = (html: string, baseUrl: string) => {
  const result = turn.then(() => {
    const start = performance.now();
    try {
      return sanitizeArticle(html, baseUrl);
    } finally {
      busy += performance.now() - start;
    }
  });
  turn = result
    .catch(() => {})
    .then(async () => {
      if (busy < 20) return;
      const pause = busy;
      busy = 0;
      await setTimeout(pause);
    });
  return result;
};

const getContents = async (userId: string, ids: number[]) => {
  const res = await pool.query<ContentRow>(
    `SELECT items.id, items.title, link, content, sort_at,
       read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
       channels.id AS channel_id, feeds.url AS feed_url, base_url,
       coalesce(nullif(channels.name, ''), nullif(feeds.title, '')) AS feed_title
     FROM ${ACCESSIBLE} AND items.id IN (
       SELECT id FROM (
         SELECT id, sum(bytes) OVER (ORDER BY id DESC) - bytes AS bytes_before
         FROM items, coalesce(octet_length(content), 0) AS bytes
         WHERE id = ANY ($2::int[])
       ) AS sized
       WHERE bytes_before < $3
     )
     ORDER BY items.id DESC`,
    [userId, ids, MAX_BYTES]
  );
  const contents = [];
  for (const item of res.rows) {
    const html =
      item.content === null
        ? null
        : await sanitizeInTurn(item.content, item.link || item.base_url);
    contents.push({
      id: longId(item.id),
      title: item.title || "Untitled",
      published: Math.floor(item.sort_at.getTime() / 1000),
      canonical: item.link ? [{ href: item.link }] : [],
      summary: { content: html ?? TOO_LONG },
      categories: [
        `${STATE}reading-list`,
        ...(item.read ? [`${STATE}read`] : []),
        ...(item.saved ? [`${STATE}starred`] : []),
      ],
      origin: {
        // Saved from a feed the user no longer follows: 0 is no feed.
        streamId: `feed/${item.channel_id ?? 0}`,
        title: item.feed_title ?? new URL(item.feed_url).hostname,
        htmlUrl: new URL(item.feed_url).origin,
      },
    });
  }
  return contents;
};

export const getItemsContents = (userId: string, ids: string[]) =>
  getContents(userId, parseItemIds(ids, MAX_CONTENTS));

export const getStreamContents = async (userId: string, options: StreamOptions) => {
  const limit = Math.min(options.limit ?? 20, MAX_CONTENTS);
  const { ids, continuation } = await listItemIds(userId, { ...options, limit });
  const items = await getContents(userId, ids);
  // Those that did not fit (MAX_BYTES) come with the next page.
  const last = items.at(-1);
  const next =
    last && items.length < ids.length ? parseItemId(last.id) : continuation;
  return {
    id: options.stream,
    updated: Math.floor(Date.now() / 1000),
    items,
    ...(next && { continuation: String(next) }),
  };
};

// Waits for a clean-up that may be deleting these articles, and makes the next
// one wait: a DELETE would not notice that one was saved meanwhile.
const lockFeeds = (client: PoolClient, ids: number[]) =>
  client.query(
    `SELECT 1 FROM feeds WHERE id IN (SELECT feed_id FROM items WHERE id = ANY ($1::int[]))
     ORDER BY id FOR SHARE`,
    [ids]
  );

// Marks articles as read or saved, or not. Other tags are ignored: Newsboat
// also sends "kept-unread". So are stars for which the user has no room: after an
// error, Capy Reader would send all waiting stars again with every refresh, and
// one that does not fit would block the others.
export const editTags = async (
  userId: string,
  itemIds: string[],
  add: string[],
  remove: string[]
) => {
  const ids = parseItemIds(itemIds, MAX_IDS);
  const adds = add.map(state);
  const removes = remove.map(state);

  await transaction(async (client) => {
    await lockFeeds(client, ids);
    const tooLarge = new Set(
      adds.includes("starred") ? await withoutRoom(client, userId, ids) : []
    );
    for (const [name, column] of [["read", "read_at"], ["starred", "saved_at"]]) {
      if (!adds.includes(name) && !removes.includes(name)) continue;
      // Unread keeps the row, so that start_channels does not mark it read
      // again. What is already set keeps its time.
      await client.query(
        `INSERT INTO item_states AS state (user_id, item_id, ${column})
         SELECT $1, items.id, CASE WHEN $3 THEN now() END
         FROM ${ACCESSIBLE} AND items.id = ANY ($2::int[])
         ORDER BY items.id
         ON CONFLICT (user_id, item_id) DO UPDATE
           SET ${column} = CASE WHEN $3 THEN coalesce(state.${column}, now()) END`,
        [
          userId,
          name === "starred" ? ids.filter((id) => !tooLarge.has(id)) : ids,
          adds.includes(name),
        ]
      );
    }
  });
};

// Hidden articles stay unread, as with "Mark all as read" on the web. So do those
// that arrived after until, if the app says when it last synced (0: it does not).
export const markFeedRead = async (userId: string, stream: string, until: number) => {
  const feedId = parseFeedId(stream);
  if (feedId === undefined) throw new ReaderError("Unknown stream");

  // In microseconds, but some apps send milliseconds or seconds.
  while (until > 0 && until < 1e15) until *= 1000;

  await pool.query(
    `INSERT INTO item_states AS state (user_id, item_id, read_at)
     SELECT channels.user_id, items.id, now()
     FROM items JOIN channels USING (feed_id)
       LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
     WHERE channels.id = $2 AND channels.user_id = $1 AND NOT ${hidden("$4")}
       AND ($3::float8 = 0 OR items.created_at <= to_timestamp($3 / 1000000))
     ORDER BY items.id
     ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at
     WHERE state.read_at IS NULL`,
    [userId, feedId, until, await getMuted(userId)]
  );
};
