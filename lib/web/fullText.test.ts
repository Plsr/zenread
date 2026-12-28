import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { loadFullText } from "./fullText.ts";

const SENTENCE = "The committee met on Tuesday, and it talked at length about bees. ";
const TEASER = "<p>The committee met on Tuesday.</p>";
const article = (body: string, head = "") =>
  `<!doctype html><html><head><title>Bees</title>${head}</head><body>
   <nav><a href="/">Home</a> <a href="/news">News</a></nav>
   <main><article>${body}</article></main>
   <footer>Copyright</footer></body></html>`;
const BODY = `<p>${SENTENCE.repeat(5)}</p>`.repeat(4);

const pages: Record<string, string> = {
  "/article": article(`${BODY}<p><a href="more">More bees</a><img src="/bee.png"></p>`),
  "/based": article(BODY, '<base href="/archive/">'),
  "/scripted": article(BODY, '<base href="javascript:alert(1)//">'),
  "/minimal": `<!doctype html><title>Bees</title><p>Intro</p>${BODY}`,
  "/empty": article(""),
  "/teaser": article(TEASER),
  "/consent": article(
    `<p>We and our partners use cookies to store information on a device, such as identifiers, and to measure the audience. Choose whether you agree. ${"You can change your choice at any time in the settings. ".repeat(4)}</p>`
  ),
  "/menu": article(`<p>${`<a href="/x">${SENTENCE}</a> `.repeat(20)}</p>`),
  "/markup": article(`<p>${"Bees &amp; wasps. ".repeat(26_000)}</p>`),
  "/paywall": article(
    BODY,
    '<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree": "False"}</script>'
  ),
  "/hostile": article("<div>".repeat(3_000) + SENTENCE),
  "/": article(BODY),
};

const server = http.createServer((req, res) => {
  const path = req.url ?? "/";
  if (path === "/removed") return res.writeHead(302, { location: "/" }).end();
  if (path === "/file.pdf") res.setHeader("content-type", "application/pdf");
  else res.setHeader("content-type", "text/html; charset=utf-8");
  if (!(path in pages) && path !== "/file.pdf") res.statusCode = 404;
  res.end(pages[path]);
});
let base: string;

before(async () => {
  process.env.ALLOW_PRIVATE_FEEDS = "true";
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

test("extracts the article without the page around it", async () => {
  const { url, html } = await loadFullText(`${base}/article`, TEASER);

  assert.equal(url, `${base}/article`);
  assert.equal(html.split(SENTENCE.trim()).length - 1, 20);
  assert.match(html, /More bees/);
  assert.match(html, /bee\.png/);
  assert.doesNotMatch(html, /Home|Copyright/);
});

test("reads pages that leave out the html and body tags", async () => {
  const { html } = await loadFullText(`${base}/minimal`, TEASER);
  assert.equal(html.split(SENTENCE.trim()).length - 1, 20);
});

test("returns the address that links on the page are relative to", async () => {
  const { url } = await loadFullText(`${base}/based`, TEASER);
  assert.equal(url, `${base}/archive/`);
  assert.equal((await loadFullText(`${base}/scripted`, TEASER)).url, `${base}/scripted`);
});

test("refuses what is not the whole article", async () => {
  for (const [path, message] of [
    ["/missing", /error \(404\)/],
    ["/file.pdf", /not a web page/],
    ["/removed", /different page/],
    ["/empty", /Could not find/],
    ["/teaser", /Could not find/],
    ["/consent", /Could not find/],
    ["/menu", /Could not find/],
    ["/markup", /Could not find/],
    ["/paywall", /subscribers/],
  ] as const) {
    await assert.rejects(loadFullText(base + path, TEASER), message, path);
  }
  await assert.rejects(
    loadFullText(`${base}/article`, BODY.repeat(2)),
    /no more text than the feed/
  );
});

test("gives up on a hostile page without blocking the server", async () => {
  let longest = 0;
  let last = performance.now();
  setInterval(() => {
    longest = Math.max(longest, performance.now() - last);
    last = performance.now();
  }, 10).unref();

  const hostile = assert.rejects(
    loadFullText(`${base}/hostile`, TEASER),
    /too complex/
  );
  // These wait for it, and for each other.
  await Promise.all([1, 2, 3].map(() => loadFullText(`${base}/article`, TEASER)));
  await hostile;

  assert.ok(longest < 500, `blocked for ${longest} ms`);
});
