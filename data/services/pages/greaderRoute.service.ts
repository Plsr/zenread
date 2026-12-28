import {
  editTags,
  getItemsContents,
  getStreamContents,
  listItemIds,
  listSubscriptions,
  listTags,
  markFeedRead,
} from "@/data/context/reader";
import { getVisitor } from "@/data/context/visitor";
import { findTokenUser } from "@/data/repositories/appPasswords.repo";
import { claim, HOUR, release } from "@/data/repositories/limits.repo";
import type { Result } from "@/lib/types";
import { tokenFrom } from "@/lib/util/appPasswords";
import { ReaderError, type ReaderErrorCode } from "@/lib/util/readerIds";

type Answer = string | object; // text, or JSON

type Request = {
  path: string; // after /api/greader/
  query: URLSearchParams;
  // Reads the body, once the app is known. Undefined for a GET request.
  readForm?: () => Promise<URLSearchParams>;
  token?: string;
  signal: AbortSignal;
};

const signIn = async (
  form: () => Promise<URLSearchParams>
): Promise<Result<Answer, "too-many-attempts" | "unauthenticated">> => {
  const key = `reader:${await getVisitor()}`;
  // Up front, or parallel requests could all pass before one has failed.
  if (!(await claim(key, 20, HOUR))) return { error: "too-many-attempts" };

  const fields = await form();
  const token = tokenFrom(fields.get("Passwd") ?? "");
  // Postgres raises an error for NUL characters.
  const email = (fields.get("Email") ?? "").trim().replaceAll("\0", "");
  if (!(await findTokenUser(token, email))) {
    return { error: "unauthenticated" };
  }
  await release(key); // only failed ones count
  return { data: `SID=${token}\nLSID=null\nAuth=${token}\n` };
};

const number = (value: string | null, maxDigits = 10) => {
  if (value === null || value === "") return undefined;
  if (!/^\d+$/.test(value) || value.length > maxDigits) {
    throw new ReaderError("invalid-number");
  }
  return Number(value);
};

const streamOptions = (query: URLSearchParams, stream: string) => ({
  stream,
  exclude: query.get("xt") ?? undefined,
  since: number(query.get("ot")),
  after: number(query.get("c")),
  limit: number(query.get("n")),
});

const get = async (
  path: string,
  query: URLSearchParams,
  userId: string
): Promise<Answer | undefined> => {
  switch (path) {
    case "reader/api/0/token":
      return "unused"; // sent back as T with every change
    case "reader/api/0/subscription/list":
      return { subscriptions: await listSubscriptions(userId) };
    case "reader/api/0/tag/list":
      return { tags: await listTags(userId) };
    case "reader/api/0/stream/items/ids": {
      const { ids, ...rest } = await listItemIds(
        userId,
        streamOptions(query, query.get("s") ?? "")
      );
      return { itemRefs: ids.map((id) => ({ id: String(id) })), ...rest };
    }
  }
  const stream = /^reader\/api\/0\/stream\/contents\/(.+)$/.exec(path)?.[1];
  if (stream) return getStreamContents(userId, streamOptions(query, stream));
};

const post = async (
  path: string,
  form: URLSearchParams,
  userId: string
): Promise<Answer | undefined> => {
  switch (path) {
    case "reader/api/0/stream/items/contents":
      return {
        id: "user/-/state/com.google/reading-list",
        updated: Math.floor(Date.now() / 1000),
        items: await getItemsContents(userId, form.getAll("i")),
      };
    case "reader/api/0/edit-tag":
      await editTags(userId, form.getAll("i"), form.getAll("a"), form.getAll("r"));
      return "OK";
    case "reader/api/0/mark-all-as-read":
      await markFeedRead(userId, form.get("s") ?? "", number(form.get("ts"), 17) ?? 0);
      return "OK";
  }
};

// One request at a time per account, so that nobody can take up the server or
// all database connections. The others wait: Capy Reader sends eight at once.
// ponytail: counted per process; use database locks with several app servers.
const MAX_WAITING = 50;
const queues = new Map<string, { last: Promise<unknown>; length: number }>();

const inTurn = async <T,>(
  userId: string,
  run: () => Promise<T>
): Promise<T | "too-many-requests"> => {
  const queue = queues.get(userId) ?? { last: Promise.resolve(), length: 0 };
  if (queue.length >= MAX_WAITING) return "too-many-requests";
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

// Answers a request of a phone app. It knows only app passwords and their tokens,
// never the web session.
export const getGreaderRoute = async ({
  path,
  query,
  readForm,
  token,
  signal,
}: Request): Promise<
  Result<
    Answer,
    | "unauthenticated"
    | "too-many-attempts"
    | "too-many-requests"
    | "cancelled"
    | "not-implemented"
    | ReaderErrorCode
  >
> => {
  try {
    if (readForm && path === "accounts/ClientLogin") return await signIn(readForm);

    const userId = token && (await findTokenUser(token));
    if (!userId) return { error: "unauthenticated" };

    const form = await readForm?.();
    const result = await inTurn(
      userId,
      async (): Promise<Result<Answer, "cancelled" | "not-implemented">> => {
        // Nobody waits for this answer anymore. Changes are still carried out.
        if (path.includes("/stream/") && signal.aborted) return { error: "cancelled" };
        const answer = await (form
          ? post(path, form, userId)
          : get(path, query, userId));
        return answer === undefined ? { error: "not-implemented" } : { data: answer };
      }
    );
    return result === "too-many-requests" ? { error: result } : result;
  } catch (error) {
    if (error instanceof ReaderError) return { error: error.code };
    throw error;
  }
};
