// Runs in its own thread: see fullText.ts. linkedom executes no scripts and
// loads nothing.
import { parentPort } from "node:worker_threads";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";

export type Request = { page: string; feedHtml: string };
export type Extracted = {
  html: string;
  text: string;
  feedText: string;
  linkText: string; // the part of text that is inside links
  base: string | null; // the page's <base href>
};

const plain = (text?: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

parentPort?.once("message", ({ page, feedHtml }: Request) => {
  const feed = parseHTML(`<!doctype html><html><body>${feedHtml}</body></html>`);
  let { document } = parseHTML(page);
  // Both tags are optional in HTML, but linkedom does not add them.
  if (!document.querySelector("html > body")) {
    ({ document } = parseHTML(`<!doctype html><html><body>${page}</body></html>`));
  }
  const base = document.querySelector("base[href]")?.getAttribute("href") ?? null;
  // Changes the document, and returns null when it finds nothing.
  const article = new Readability<HTMLElement>(document, {
    serializer: (element) => element as HTMLElement,
  }).parse();
  const links = [...(article?.content?.querySelectorAll("a") ?? [])];

  parentPort?.postMessage({
    html: article?.content?.innerHTML ?? "",
    text: plain(article?.textContent),
    feedText: plain(feed.document.body.textContent),
    linkText: plain(links.map((link) => link.textContent).join(" ")),
    base,
  } satisfies Extracted);
});
