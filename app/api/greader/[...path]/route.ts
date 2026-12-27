import type { NextRequest } from "next/server";
import { getGreaderRoute } from "@/data/services/pages/greaderRoute.service";
import { mutedErrors } from "@/lib/util/mutedErrors";
import { ReaderError } from "@/lib/util/readerIds";

// The Google Reader API for phone apps. It knows only app passwords and their
// tokens, never the web session: browsers send cookies along with requests from
// other sites, but not the Authorization header, so no other check is needed.

const PREFIX = "/api/greader/";
const MAX_BODY = 1_000_000;
const headers = { "cache-control": "private, no-store" };

const text = (body: string, status = 200) => new Response(body, { status, headers });

const readForm = async (request: Request) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > MAX_BODY) throw new ReaderError("request-too-large");
    chunks.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString());
};

// Newsboat escapes the slash in "feed/1".
const pathOf = (request: NextRequest) => {
  try {
    return decodeURIComponent(request.nextUrl.pathname.slice(PREFIX.length));
  } catch {
    return undefined;
  }
};

const handle = async (request: NextRequest) => {
  const path = pathOf(request);
  if (path === undefined) return text("Invalid address", 400);

  const { data, error } = await getGreaderRoute({
    path,
    query: request.nextUrl.searchParams,
    readForm: request.method === "POST" ? () => readForm(request) : undefined,
    token: /^GoogleLogin auth=(\w+)$/.exec(request.headers.get("authorization") ?? "")?.[1],
    signal: request.signal,
  });

  switch (error) {
    case undefined:
      return typeof data === "string" ? text(data) : Response.json(data, { headers });
    case "unauthenticated":
      return text("Unauthorized", 401);
    case "too-many-attempts":
      return text("Too many failed attempts. Try again in an hour.", 429);
    case "too-many-requests":
      return text("Too many requests at once", 429);
    case "cancelled":
      return text("Cancelled", 499);
    case "not-implemented":
      return text("Not implemented", 501);
    case "lists-loading":
    case "too-many-lists":
    case "mutes-too-slow":
      // Apps keep what they have and ask again later.
      return text(mutedErrors[error], 503);
    case "invalid-item-id":
      return text("Invalid item id", 400);
    case "invalid-number":
      return text("Invalid number", 400);
    case "too-many-items":
      return text("Too many items", 400);
    case "unknown-stream":
      return text("Unknown stream", 400);
    case "unknown-filter":
      return text("Unknown filter", 400);
    case "request-too-large":
      return text("Request too large", 400);
  }
};

export { handle as GET, handle as POST };
