import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { findFeedLinks, loadFeedOrLinks, parseAddress } from "./discover.ts";
import { loadFeed } from "./feed.ts";

const PAGE = "https://example.com/blog/";
const link = (href: string, rest = 'type="application/rss+xml"') =>
  `<link rel="alternate" ${rest} href="${href}">`;
const urls = (html: string) => findFeedLinks(html, PAGE).map(({ url }) => url);

test("parseAddress adds https:// when there is no scheme", () => {
  for (const [input, expected] of [
    ["example.com", "https://example.com/"],
    ["  www.example.com/blog?a=1 ", "https://www.example.com/blog?a=1"],
    ["//example.com/feed", "https://example.com/feed"],
    ["localhost:3000/feed", "https://localhost:3000/feed"],
    ["http://example.com", "http://example.com/"],
    ["HTTPS://Example.com/Feed", "https://example.com/Feed"],
    ["example.com/feed#top", "https://example.com/feed"],
    ["münchen.de", "https://xn--mnchen-3ya.de/"],
  ]) {
    assert.equal(parseAddress(input)?.href, expected, input);
  }
});

test("parseAddress refuses what is not a web address", () => {
  for (const input of [
    "",
    "   ",
    "my favourite blog",
    "ftp://example.com/feed",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "me@example.com",
    "mailto:me@example.com",
    "https://user:password@example.com/feed",
  ]) {
    assert.equal(parseAddress(input), null, input);
  }
});

test("finds RSS, Atom and RDF links with their titles", () => {
  const html = `<!doctype html><html><head><title>Blog</title>
    ${link("/feed", 'type="application/rss+xml" title="Posts &amp; notes"')}
    <LINK REL="Alternate" TYPE="Application/Atom+XML; charset=utf-8" HREF="atom.xml">
    ${link("https://cdn.example.net/rdf", "type='application/rdf+xml'")}`;

  assert.deepEqual(findFeedLinks(html, PAGE), [
    { url: "https://example.com/feed", title: "Posts & notes" },
    { url: "https://example.com/blog/atom.xml", title: "https://example.com/blog/atom.xml" },
    { url: "https://cdn.example.net/rdf", title: "https://cdn.example.net/rdf" },
  ]);
});

test("ignores links that are not feeds", () => {
  assert.deepEqual(
    urls(`
      <link rel="stylesheet" type="application/rss+xml" href="/a">
      <link rel="alternate" hreflang="de" href="/de">
      <link rel="alternate" type="application/json+oembed" href="/oembed">
      <link rel="alternate" type="application/rss+xml">
      ${link("javascript:alert(1)")}
      ${link("http://[broken")}
      <!-- ${link("/comment")} -->
      <script>const s = '${link("/script")}'</script>
      <a rel="alternate" type="application/rss+xml" href="/anchor">Feed</a>`),
    []
  );
});

test("lists a feed once", () => {
  assert.deepEqual(urls(link("/feed") + link("https://example.com/feed#top")), [
    "https://example.com/feed",
  ]);
});

test("resolves against the first <base>, wherever it is", () => {
  assert.deepEqual(
    urls(link("rss") + '<base target="_top"><base href="/news/"><base href="/no/">'),
    ["https://example.com/news/rss"]
  );
  assert.deepEqual(urls('<base href="data:text/plain,x">' + link("rss")), [
    "https://example.com/blog/rss",
  ]);
});

test("is not slowed down by a deep page", { timeout: 2000 }, () => {
  assert.deepEqual(urls(link("/a") + "<b>".repeat(500_000) + link("/b")), [
    "https://example.com/a",
  ]);
  // Tags that end by themselves do not count.
  assert.equal(urls("<br><p>".repeat(1000) + link("/b")).length, 1);
});

test("does not search all of a huge page", () => {
  const link = '<link rel="alternate" type="application/rss+xml" href="/feed">';
  const text = "word ".repeat(300_000);
  assert.equal(findFeedLinks(link + text, "https://example.com/").length, 1);
  assert.equal(findFeedLinks(text + link, "https://example.com/").length, 0);
});

test("limits the number of feeds", () => {
  const html = Array.from({ length: 1000 }, (_, i) => link(`/feed/${i}`)).join("");
  assert.equal(urls(html).length, 50);
});

test("loads a feed or a page's links, with the address check on both requests", async (t) => {
  const server = createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(302, { location: "/blog/" }).end();
    } else if (req.url === "/blog/") {
      res.end(`<!doctype html><meta charset="utf-8"><br>${link("rss")}`);
    } else if (req.url === "/complex") {
      res.end(`<?xml version="1.0"?><rss><channel>${link("/x")}${"<a>".repeat(1000)}`);
    } else {
      res.end("<rss><channel><title>Blog</title></channel></rss>");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const before = process.env.ALLOW_PRIVATE_FEEDS;
  t.after(() => {
    server.close();
    if (before === undefined) delete process.env.ALLOW_PRIVATE_FEEDS;
    else process.env.ALLOW_PRIVATE_FEEDS = before;
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const feedUrl = `${origin}/blog/rss`; // relative to where the redirect led

  process.env.ALLOW_PRIVATE_FEEDS = "true";
  assert.deepEqual(await loadFeedOrLinks(origin), {
    links: [{ url: feedUrl, title: feedUrl }],
  });
  const direct = await loadFeedOrLinks(feedUrl);
  assert.equal("feed" in direct && direct.feed.title, "Blog");
  await assert.rejects(loadFeedOrLinks(`${origin}/complex`), /too complex/);

  delete process.env.ALLOW_PRIVATE_FEEDS;
  await assert.rejects(loadFeedOrLinks(origin), /not on the public internet/);
  await assert.rejects(loadFeed(feedUrl), /not on the public internet/);
});
