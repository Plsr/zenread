import type { NextRequest } from "next/server";
import { getTokenUser, tokenFrom } from "@/lib/appPasswords";
import { LoadError } from "@/lib/fetchUrl";
import { claim, getVisitor, HOUR, isAvailable } from "@/lib/limits";
import {
  editTags,
  getItemsContents,
  getStreamContents,
  listItemIds,
  listSubscriptions,
  listTags,
  markFeedRead,
} from "@/lib/reader";
import { ReaderError } from "@/lib/readerIds";

// The Google Reader API for phone apps. It knows only app passwords and their
// tokens, never the web session: browsers send cookies along with requests from
// other sites, but not the Authorization header, so no other check is needed.

const PREFIX = "/api/greader/";
const MAX_BODY = 1_000_000;
const headers = { "cache-control": "private, no-store" };

const text = (body: string, status = 200) => new Response(body, { status, headers });
const json = (body: object) => Response.json(body, { headers });

const readForm = async (request: Request) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > MAX_BODY) throw new ReaderError("Request too large");
    chunks.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString());
};

const signIn = async (request: Request) => {
  const key = `reader:${await getVisitor()}`;
  if (!(await isAvailable(key, 20))) {
    return text("Too many failed attempts. Try again in an hour.", 429);
  }
  const form = await readForm(request);
  const token = tokenFrom(form.get("Passwd") ?? "");
  // Postgres raises an error for NUL characters.
  const email = (form.get("Email") ?? "").trim().replaceAll("\0", "");
  if (!(await getTokenUser(token, email))) {
    await claim(key, 20, HOUR);
    return text("Unauthorized", 401);
  }
  return text(`SID=${token}\nLSID=null\nAuth=${token}\n`);
};

const number = (value: string | null, maxDigits = 10) => {
  if (value === null || value === "") return undefined;
  if (!/^\d+$/.test(value) || value.length > maxDigits) throw new ReaderError("Invalid number");
  return Number(value);
};

const streamOptions = (query: URLSearchParams, stream: string) => ({
  stream,
  exclude: query.get("xt") ?? undefined,
  since: number(query.get("ot")),
  after: number(query.get("c")),
  limit: number(query.get("n")),
});

const get = async (path: string, query: URLSearchParams, userId: string) => {
  switch (path) {
    case "reader/api/0/token":
      return text("unused"); // sent back as T with every change
    case "reader/api/0/subscription/list":
      return json({ subscriptions: await listSubscriptions(userId) });
    case "reader/api/0/tag/list":
      return json({ tags: await listTags(userId) });
    case "reader/api/0/stream/items/ids": {
      const { ids, ...rest } = await listItemIds(
        userId,
        streamOptions(query, query.get("s") ?? "")
      );
      return json({ itemRefs: ids.map((id) => ({ id: String(id) })), ...rest });
    }
  }
  const stream = /^reader\/api\/0\/stream\/contents\/(.+)$/.exec(path)?.[1];
  if (stream) return json(await getStreamContents(userId, streamOptions(query, stream)));
};

const post = async (path: string, form: URLSearchParams, userId: string) => {
  switch (path) {
    case "reader/api/0/stream/items/contents":
      return json({
        id: "user/-/state/com.google/reading-list",
        updated: Math.floor(Date.now() / 1000),
        items: await getItemsContents(userId, form.getAll("i")),
      });
    case "reader/api/0/edit-tag":
      await editTags(userId, form.getAll("i"), form.getAll("a"), form.getAll("r"));
      return text("OK");
    case "reader/api/0/mark-all-as-read":
      await markFeedRead(userId, form.get("s") ?? "", number(form.get("ts"), 17) ?? 0);
      return text("OK");
  }
};

// One request at a time per account, so that nobody can take up the server or
// all database connections. The others wait: Capy Reader sends eight at once.
// ponytail: counted per process; use database locks with several app servers.
const MAX_WAITING = 50;
const queues = new Map<string, { last: Promise<unknown>; length: number }>();

const inTurn = async <T,>(userId: string, run: () => Promise<T>) => {
  const queue = queues.get(userId) ?? { last: Promise.resolve(), length: 0 };
  if (queue.length >= MAX_WAITING) return text("Too many requests at once", 429);
  queues.set(userId, queue);
  queue.length++;
  const result = queue.last.then(run);
  queue.last = result.catch(() => {});
  try {
    return await result;
  } finally {
    if (--queue.length === 0) queues.delete(userId);
  }
};

const handle = async (request: NextRequest) => {
  try {
    const { pathname, searchParams } = request.nextUrl;
    // Newsboat escapes the slash in "feed/1".
    const path = decodeURIComponent(pathname.slice(PREFIX.length));
    const isPost = request.method === "POST";
    if (isPost && path === "accounts/ClientLogin") return await signIn(request);

    const token = /^GoogleLogin auth=(\w+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
    const userId = token && (await getTokenUser(token));
    if (!userId) return text("Unauthorized", 401);

    const form = isPost && (await readForm(request));
    const response = await inTurn(userId, async () => {
      // Nobody waits for this answer anymore. Changes are still carried out.
      if (path.includes("/stream/") && request.signal.aborted) return text("Cancelled", 499);
      return form ? post(path, form, userId) : get(path, searchParams, userId);
    });
    return response ?? text("Not implemented", 501);
  } catch (error) {
    if (error instanceof ReaderError || error instanceof URIError) {
      return text(error.message, 400);
    }
    // Muted words took too long. Apps keep what they have and ask again later.
    if (error instanceof LoadError) return text(error.message, 503);
    throw error;
  }
};

export { handle as GET, handle as POST };
