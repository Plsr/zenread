import { setTimeout } from "node:timers/promises";
import { listNamedChannels } from "@/data/repositories/channels.repo";
import {
  findItems,
  listItemIds as findItemIds,
  markFeedRead as saveFeedRead,
  setStates,
} from "@/data/repositories/items.repo";
import { articleTitle, feedName } from "@/lib/feeds/display";
import { sanitizeArticle } from "@/lib/feeds/sanitize";
import { longId, parseItemId, ReaderError } from "@/lib/util/readerIds";
import { getFolders } from "./channels";
import { getMuted } from "./mutes";

// The parts of the Google Reader API that reader apps use, served
// by app/api/greader. Every function takes the user and only touches articles
// of feeds they follow, or that they saved. They throw a ReaderError if the
// request is wrong.

const STATE = "user/-/state/com.google/";
const LABEL = "user/-/label/";
const MAX_IDS = 10_000;
const MAX_CONTENTS = 250;

// Sanitizing blocks the server, so one response stops after this many bytes of
// articles. Apps ask again for the ones that are missing.
const MAX_BYTES = 3_000_000;

const parseItemIds = (values: string[], max: number) => {
  if (values.length > max) throw new ReaderError("too-many-items");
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

const parseStream = (stream: string) => {
  const channelId = parseFeedId(stream);
  if (channelId !== undefined) return { channelId };
  const folderName = folder(stream);
  if (folderName) return { folderName };
  switch (state(stream)) {
    case "reading-list":
      return "followed";
    case "read":
      return "read";
    case "starred":
      return "saved";
  }
  throw new ReaderError("unknown-stream");
};

const getMutedIds = async (userId: string) => {
  const muted = await getMuted(userId);
  if (typeof muted === "string") throw new ReaderError(muted);
  return muted;
};

export const listSubscriptions = async (userId: string) =>
  (await listNamedChannels(userId)).map(({ id, url, name, folder }) => ({
    id: `feed/${id}`,
    title: feedName({ name, url }),
    categories: folder === null ? [] : [{ id: LABEL + folder, label: folder }],
    url,
    htmlUrl: new URL(url).origin,
  }));

export const listTags = async (userId: string) => [
  { id: `${STATE}starred` },
  ...(await getFolders(userId)).map(({ name }) => ({ id: LABEL + name, type: "folder" })),
];

type StreamOptions = {
  stream: string;
  exclude?: string;
  since?: number; // seconds, by arrival
  after?: number; // the continuation: the last id of the page before
  limit?: number;
};

// Ids, newest arrival first.
export const listItemIds = async (
  userId: string,
  { stream, exclude, since = 0, after = 2 ** 31 - 1, limit = 20 }: StreamOptions
) => {
  const parsed = parseStream(stream);
  if (exclude && state(exclude) !== "read") throw new ReaderError("unknown-filter");

  const count = Math.min(Math.max(limit, 1), MAX_IDS);
  const found = await findItemIds(
    userId,
    parsed,
    {
      unreadOnly: Boolean(exclude),
      since,
      before: Math.min(after, 2 ** 31 - 1),
      limit: count + 1,
    },
    await getMutedIds(userId)
  );
  const ids = found.slice(0, count);
  return {
    ids,
    ...(found.length > count && { continuation: String(ids.at(-1)) }),
  };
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
  const contents = [];
  for (const item of await findItems(userId, ids, MAX_BYTES)) {
    const html =
      item.content === null
        ? null
        : await sanitizeInTurn(item.content, item.link || item.base_url);
    contents.push({
      id: longId(item.id),
      title: articleTitle(item.title),
      published: Math.floor(item.sort_at.getTime() / 1000),
      // NetNewsWire takes the link only from "alternate".
      canonical: item.link ? [{ href: item.link }] : [],
      alternate: item.link ? [{ href: item.link }] : [],
      summary: { content: html ?? TOO_LONG },
      categories: [
        `${STATE}reading-list`,
        ...(item.read ? [`${STATE}read`] : []),
        ...(item.saved ? [`${STATE}starred`] : []),
      ],
      origin: {
        // Saved from a feed the user no longer follows: 0 is no feed.
        streamId: `feed/${item.channel_id ?? 0}`,
        title: feedName(item),
        htmlUrl: new URL(item.url).origin,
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
  const adds = add.map(state);
  const removes = remove.map(state);
  const change = (tag: string) =>
    adds.includes(tag) ? true : removes.includes(tag) ? false : undefined;

  await setStates(userId, parseItemIds(itemIds, MAX_IDS), {
    read: change("read"),
    saved: change("starred"),
  });
};

// Hidden articles stay unread, as with "Mark all as read" on the web. So do those
// that arrived after until, if the app says when it last synced (0: it does not).
export const markFeedRead = async (userId: string, stream: string, until: number) => {
  const feedId = parseFeedId(stream);
  if (feedId === undefined) throw new ReaderError("unknown-stream");

  // In microseconds, but some apps send milliseconds or seconds.
  while (until > 0 && until < 1e15) until *= 1000;

  await saveFeedRead(userId, feedId, until, await getMutedIds(userId));
};
