import "server-only";
import { setTimeout } from "node:timers/promises";
import { tokenFrom } from "@/lib/appPasswords";
import { BusyError } from "@/lib/errors";
import { articleTitle, feedName } from "@/lib/feeds/display";
import { sanitizeArticle } from "@/lib/feeds/sanitize";
import { longId, parseItemId, RequestError } from "@/lib/readerIds";
import { visitorFrom } from "@/lib/visitor";
import { accessible, FOLLOWED, hidden, NAME } from "./access";
import { findTokenUser } from "./account";
import { lockForSaving, setState } from "./articles";
import { getChannels, getFolders } from "./channels";
import { claim, fragment, HOUR, sql, transaction, when } from "./db";
import { getMutedIds } from "./mutes";

// The parts of the Google Reader API that reader apps use. It knows only app
// passwords and their tokens, never the web session: browsers send cookies along
// with requests from other sites, but not the Authorization header, so no other
// check is needed.

const STATE = "user/-/state/com.google/";
const LABEL = "user/-/label/";
const MAX_ID = 2 ** 31 - 1; // Postgres raises an error for higher ones.
const MAX_IDS = 10_000;
const MAX_CONTENTS = 250;
const MAX_BODY = 1_000_000;

// Sanitizing blocks the server, so one response stops after this many bytes of
// articles. Apps ask again for the ones that are missing.
const MAX_BYTES = 3_000_000;

const parseItemIds = (values: string[], max: number) => {
  if (values.length > max) throw new RequestError("Too many items");
  return values.map(parseItemId).filter((id) => id <= MAX_ID);
};

const parseNumber = (value: string | null, fallback: number, maxDigits = 10) => {
  if (!value) return fallback;
  if (!/^\d+$/.test(value) || value.length > maxDigits) throw new RequestError("Invalid number");
  return Number(value);
};

// "user/<their id>/..." means the same as "user/-/...".
const stateOf = (stream: string) => /^user\/[^/]+\/state\/com\.google\/(.+)$/.exec(stream)?.[1];

const parseFeedId = (stream: string) => {
  const id = Number(/^feed\/(\d{1,10})$/.exec(stream)?.[1]);
  return id <= MAX_ID ? id : undefined;
};

// The articles of a feed, a folder by its name, all followed feeds, or with a state
const inStream = (userId: string, stream: string) => {
  const feedId = parseFeedId(stream);
  if (feedId !== undefined) return fragment`channels.id = ${feedId}`;
  // Postgres raises an error for NUL characters.
  const folder = /^user\/[^/]+\/label\/([^\0]+)$/.exec(stream)?.[1];
  if (folder) {
    return fragment`channels.folder_id = (
      SELECT id FROM folders WHERE user_id = ${userId} AND name = ${folder})`;
  }
  switch (stateOf(stream) ?? "") {
    case "reading-list":
      return fragment`channels.id IS NOT NULL`;
    case "read":
      return fragment`channels.id IS NOT NULL AND read_at IS NOT NULL`;
    case "starred":
      return fragment`saved_at IS NOT NULL`;
    default:
      throw new RequestError("Unknown stream");
  }
};

const listSubscriptions = async (userId: string) => {
  const [channels, folders] = await Promise.all([getChannels(userId), getFolders(userId)]);
  const names = new Map(folders.map(({ id, name }) => [id, name]));
  return channels.map(({ id, url, name, folder_id }) => {
    const folder = folder_id === null ? undefined : names.get(folder_id);
    return {
      id: `feed/${id}`,
      title: name,
      categories: folder === undefined ? [] : [{ id: LABEL + folder, label: folder }],
      url,
      htmlUrl: new URL(url).origin,
    };
  });
};

const listTags = async (userId: string) => [
  { id: `${STATE}starred` },
  ...(await getFolders(userId)).map(({ name }) => ({ id: LABEL + name, type: "folder" })),
];

// Ids, newest arrival first. Paging by id stays correct while articles arrive or
// are marked read between two pages. Hidden articles are left out as on the web,
// but feeds outside "All" are not: apps take what is missing for read.
const listItemIds = async (
  userId: string,
  stream: string,
  query: URLSearchParams,
  max: number
) => {
  const exclude = query.get("xt");
  const limit = Math.min(Math.max(parseNumber(query.get("n"), 20), 1), max);
  const since = parseNumber(query.get("ot"), 0); // seconds, by arrival
  const after = Math.min(parseNumber(query.get("c"), MAX_ID), MAX_ID); // the continuation
  const condition = inStream(userId, stream);
  if (exclude && stateOf(exclude) !== "read") throw new RequestError("Unknown filter");

  const found = await sql<{ id: number }>`
    SELECT items.id FROM ${accessible(userId)} AND ${condition}
      AND NOT ${hidden(await getMutedIds(userId))}
      ${when(Boolean(exclude), fragment`AND read_at IS NULL`)}
      AND items.id < ${after} AND items.created_at >= to_timestamp(${since})
    ORDER BY items.id DESC LIMIT ${limit + 1}`;
  const ids = found.slice(0, limit).map(({ id }) => id);
  return { ids, continuation: found.length > limit ? ids.at(-1) : undefined };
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
    .catch(() => {}) // whoever asked for this one gets the error
    .then(async () => {
      if (busy < 20) return;
      const pause = busy;
      busy = 0;
      await setTimeout(pause);
    });
  return result;
};

// Leaves out the older ones after MAX_BYTES.
const getContents = async (userId: string, ids: number[]) => {
  const items = await sql<{
    id: number;
    title: string;
    link: string;
    content: string | null; // unsafe HTML, null if too long to show
    sort_at: Date;
    read: boolean;
    saved: boolean;
    channel_id: number | null; // null if the user no longer follows the feed
    name: string | null; // of the feed
    url: string; // of the feed
    base_url: string; // of the feed, for articles without a link
  }>`
    SELECT items.id, items.title, link, content, sort_at,
      read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
      channels.id AS channel_id, feeds.url, base_url, ${NAME} AS name
    FROM ${accessible(userId)} AND items.id IN (
      SELECT id FROM (
        SELECT id, sum(bytes) OVER (ORDER BY id DESC) - bytes AS bytes_before
        FROM items, coalesce(octet_length(content), 0) AS bytes
        WHERE id = ANY (${ids}::int[])
      ) AS sized
      WHERE bytes_before < ${MAX_BYTES}
    )
    ORDER BY items.id DESC`;

  const contents = [];
  for (const { content, link, read, saved, ...item } of items) {
    const html = content === null ? null : await sanitizeInTurn(content, link || item.base_url);
    const links = link ? [{ href: link }] : [];
    contents.push({
      id: longId(item.id),
      title: articleTitle(item.title),
      published: Math.floor(item.sort_at.getTime() / 1000),
      canonical: links,
      alternate: links, // NetNewsWire takes the link only from here.
      summary: { content: html ?? TOO_LONG },
      categories: [
        `${STATE}reading-list`,
        ...(read ? [`${STATE}read`] : []),
        ...(saved ? [`${STATE}starred`] : []),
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

const now = () => Math.floor(Date.now() / 1000);

const getStreamContents = async (userId: string, stream: string, query: URLSearchParams) => {
  const { ids, continuation } = await listItemIds(userId, stream, query, MAX_CONTENTS);
  const items = await getContents(userId, ids);
  // Those that did not fit (MAX_BYTES) come with the next page.
  const last = items.at(-1);
  const next = last && items.length < ids.length ? parseItemId(last.id) : continuation;
  return { id: stream, updated: now(), items, ...(next && { continuation: String(next) }) };
};

// Marks articles as read or saved, or not. Other tags are ignored: Newsboat also
// sends "kept-unread". So are stars for which the user has no room: after an error,
// Capy Reader would send all waiting stars again with every refresh, and one that
// does not fit would block the others.
const editTags = async (userId: string, form: URLSearchParams) => {
  const itemIds = parseItemIds(form.getAll("i"), MAX_IDS);
  const adds = form.getAll("a").map(stateOf);
  const removes = form.getAll("r").map(stateOf);

  await transaction(async (sql) => {
    const tooLarge = await lockForSaving(sql, userId, itemIds);
    for (const [tag, state] of [["read", "read"], ["starred", "saved"]] as const) {
      const isAdded = adds.includes(tag);
      if (!isAdded && !removes.includes(tag)) continue;
      const ids = tag === "starred" && isAdded ? itemIds.filter((id) => !tooLarge.has(id)) : itemIds;
      await setState(sql, userId, ids, state, isAdded);
    }
  });
};

// Hidden articles stay unread, as with "Mark all as read" on the web. So do those
// that arrived after `ts`, if the app says when it last synced (0: it does not).
const markFeedRead = async (userId: string, form: URLSearchParams) => {
  const channelId = parseFeedId(form.get("s") ?? "");
  let until = parseNumber(form.get("ts"), 0, 17);
  if (channelId === undefined) throw new RequestError("Unknown stream");

  // In microseconds, but some apps send milliseconds or seconds.
  while (until > 0 && until < 1e15) until *= 1000;

  await sql`
    INSERT INTO item_states AS state (user_id, item_id, read_at)
    SELECT channels.user_id, items.id, now()
    FROM ${FOLLOWED} channels.user_id = ${userId} AND channels.id = ${channelId}
      AND NOT ${hidden(await getMutedIds(userId))}
      ${when(until > 0, fragment`AND items.created_at <= to_timestamp(${until / 1e6})`)}
    ORDER BY items.id
    ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at
    WHERE state.read_at IS NULL`;
};

type Answer = string | object; // text, or JSON

const NOT_IMPLEMENTED = new RequestError("Not implemented", 501);

const get = async (path: string, query: URLSearchParams, userId: string): Promise<Answer> => {
  switch (path) {
    case "reader/api/0/token":
      return "unused"; // sent back as T with every change
    case "reader/api/0/subscription/list":
      return { subscriptions: await listSubscriptions(userId) };
    case "reader/api/0/tag/list":
      return { tags: await listTags(userId) };
    case "reader/api/0/stream/items/ids": {
      const stream = query.get("s") ?? "";
      const { ids, continuation } = await listItemIds(userId, stream, query, MAX_IDS);
      return {
        itemRefs: ids.map((id) => ({ id: String(id) })),
        ...(continuation && { continuation: String(continuation) }),
      };
    }
  }
  const stream = /^reader\/api\/0\/stream\/contents\/(.+)$/.exec(path)?.[1];
  if (!stream) throw NOT_IMPLEMENTED;
  return getStreamContents(userId, stream, query);
};

const post = async (path: string, form: URLSearchParams, userId: string): Promise<Answer> => {
  switch (path) {
    case "reader/api/0/stream/items/contents": {
      const items = await getContents(userId, parseItemIds(form.getAll("i"), MAX_CONTENTS));
      return { id: `${STATE}reading-list`, updated: now(), items };
    }
    case "reader/api/0/edit-tag":
      await editTags(userId, form);
      return "OK";
    case "reader/api/0/mark-all-as-read":
      await markFeedRead(userId, form);
      return "OK";
    default:
      throw NOT_IMPLEMENTED;
  }
};

const signIn = async (request: Request): Promise<Answer> => {
  const key = `reader:${visitorFrom(request.headers.get("x-forwarded-for"))}`;
  // Up front, or parallel requests could all pass before one has failed.
  if (!(await claim(key, 20, HOUR))) {
    throw new RequestError("Too many failed attempts. Try again in an hour.", 429);
  }
  const form = await readForm(request);
  const token = tokenFrom(form.get("Passwd") ?? "");
  // Postgres raises an error for NUL characters.
  const email = (form.get("Email") ?? "").trim().replaceAll("\0", "");
  if (!(await findTokenUser(token, email))) throw new RequestError("Unauthorized", 401);

  // Only failed ones count.
  await sql`UPDATE rate_limits SET count = count - 1 WHERE key = ${key} AND count > 0`;
  return `SID=${token}\nLSID=null\nAuth=${token}\n`;
};

// One request at a time per account, so that nobody can take up the server or
// all database connections. The others wait: Capy Reader sends eight at once.
// ponytail: counted per process; use database locks with several app servers.
const MAX_WAITING = 50;
const queues = new Map<string, { last: Promise<unknown>; length: number }>();

const inTurn = async <T,>(userId: string, run: () => Promise<T>) => {
  const queue = queues.get(userId) ?? { last: Promise.resolve(), length: 0 };
  if (queue.length >= MAX_WAITING) throw new RequestError("Too many requests at once", 429);
  queues.set(userId, queue);
  queue.length++;
  const result = queue.last.then(run);
  queue.last = result.catch(() => {}); // the caller gets the error
  try {
    return await result;
  } finally {
    if (--queue.length === 0) queues.delete(userId);
  }
};

const readForm = async (request: Request) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > MAX_BODY) throw new RequestError("Request too large");
    chunks.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString());
};

const answer = async (request: Request): Promise<Answer> => {
  const { pathname, searchParams } = new URL(request.url);
  let path: string;
  try {
    // Newsboat escapes the slash in "feed/1".
    path = decodeURIComponent(pathname.slice("/api/greader/".length));
  } catch {
    throw new RequestError("Invalid address");
  }
  const isPost = request.method === "POST";
  if (isPost && path === "accounts/ClientLogin") return signIn(request);

  const token = /^GoogleLogin auth=(\w+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const userId = token && (await findTokenUser(token));
  if (!userId) throw new RequestError("Unauthorized", 401);

  const form = isPost ? await readForm(request) : undefined;
  return inTurn(userId, () => {
    // Nobody waits for this answer anymore. Changes are still carried out.
    if (path.includes("/stream/") && request.signal.aborted) {
      throw new RequestError("Cancelled", 499);
    }
    return form ? post(path, form, userId) : get(path, searchParams, userId);
  });
};

export const handleReaderRequest = async (request: Request) => {
  const headers = { "cache-control": "private, no-store" };
  try {
    const result = await answer(request);
    return typeof result === "string"
      ? new Response(result, { headers })
      : Response.json(result, { headers });
  } catch (error) {
    if (error instanceof RequestError) {
      return new Response(error.message, { status: error.status, headers });
    }
    // Apps keep what they have and ask again later.
    if (error instanceof BusyError) return new Response(error.message, { status: 503, headers });
    throw error;
  }
};
