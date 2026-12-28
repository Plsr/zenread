import { setTimeout } from "node:timers/promises";
import { Worker } from "node:worker_threads";
import { decodeBody } from "../feeds/feed.ts";
import { LoadError } from "../feeds/LoadError.ts";
import { isTooLong } from "../feeds/sanitize.ts";
import { fetchUrl } from "./fetchUrl.ts";
import type { Extracted, Request } from "./fullText.worker.ts";

// Extraction can take minutes on a page built for it, and one process serves
// everyone. So it runs in a thread that can be stopped, and one page
// at a time, download included: the whole process can reach about 470 MB. With
// --max-old-space-size in NODE_OPTIONS it can take more: that overrides the limit.
const TIMEOUT = 5_000;
const MAX_MEMORY_MB = 256;
const MAX_WAIT = 10_000;
let busy = false;

// Shorter than this is a caption or an error, not an article.
const MIN_TEXT = 250;
// Only short texts are searched: a long article may well be about cookies.
const SHORT_TEXT = 1_500;
const NOT_AN_ARTICLE =
  /\b(cookies|consent|captcha|javascript|ad ?blocker|are you a robot|not a robot|you are human|subscribe to (read|continue)|subscribers only|already a subscriber|(sign|log) in to|create (a free|an) account|access denied)\b/i;

const oneAtATime = async <T>(run: () => Promise<T>) => {
  for (const end = Date.now() + MAX_WAIT; busy; await setTimeout(50)) {
    if (Date.now() > end) {
      throw new LoadError("Another article is being loaded. Try again in a moment");
    }
  }
  busy = true;
  try {
    return await run();
  } finally {
    busy = false;
  }
};

const extract = async (request: Request) => {
  const worker = new Worker(new URL("./fullText.worker.ts", import.meta.url), {
    resourceLimits: { maxOldGenerationSizeMb: MAX_MEMORY_MB },
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise<Extracted>((resolve, reject) => {
      timer = globalThis.setTimeout(() => reject(new Error("Extraction timed out")), TIMEOUT);
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", () => reject(new Error("Extraction stopped early")));
      worker.postMessage(request);
    });
  } catch (error) {
    throw new LoadError("This page is too complex to extract", { cause: error });
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
};

// The text of an article's own page, for feeds that only send a teaser. The
// result is unsafe HTML: render it with sanitizeArticle(html, url). Throws a
// LoadError when there is no page or its text looks incomplete.
export const loadFullText = (articleUrl: string, feedHtml: string) =>
  oneAtATime(() => load(articleUrl, feedHtml));

const load = async (articleUrl: string, feedHtml: string) => {
  const response = await fetchUrl(articleUrl, {
    accept: "text/html, application/xhtml+xml",
  });
  if (response.status < 200 || response.status >= 300) {
    throw new LoadError(`The server responded with an error (${response.status})`);
  }

  const type = response.headers["content-type"];
  if (type && !/html/i.test(type)) {
    throw new LoadError("This link is not a web page");
  }

  // Removed articles and consent walls often answer with a redirect.
  const from = new URL(articleUrl);
  const to = new URL(response.url);
  if (
    /^consent\./.test(to.hostname) ||
    (to.pathname === "/" && !to.search && from.pathname + from.search !== "/")
  ) {
    throw new LoadError("The article’s address leads to a different page");
  }

  // Postgres cannot store NUL characters.
  const page = decodeBody(response).replaceAll("\0", "");
  // Set by publishers for search engines (schema.org).
  if (/"isAccessibleForFree"\s*:\s*"?false/i.test(page)) {
    throw new LoadError("This article is only available to subscribers");
  }

  const { html, text, feedText, linkText, base } = await extract({ page, feedHtml });

  if (
    text.length < MIN_TEXT ||
    isTooLong(html) ||
    linkText.length > text.length / 2 || // a menu or a list of other articles
    (text.length < SHORT_TEXT && NOT_AN_ARTICLE.test(text))
  ) {
    throw new LoadError("Could not find the article’s text on this page");
  }
  if (text.length <= feedText.length) {
    throw new LoadError("The page has no more text than the feed");
  }

  const baseUrl = URL.parse(base ?? "", response.url);
  const isHttp = /^https?:$/.test(baseUrl?.protocol ?? "");
  return { url: isHttp && baseUrl ? baseUrl.href : response.url, html };
};
