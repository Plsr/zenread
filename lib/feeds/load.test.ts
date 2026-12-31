import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { loadFeedOrLinks } from "./load.ts";

const link = (href: string) =>
  `<link rel="alternate" type="application/rss+xml" href="${href}">`;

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
    kind: "links",
    links: [{ url: feedUrl, title: feedUrl }],
  });
  const direct = await loadFeedOrLinks(feedUrl);
  assert.equal(direct.kind === "feed" && direct.feed.title, "Blog");
  await assert.rejects(loadFeedOrLinks(`${origin}/complex`), /too complex/);

  delete process.env.ALLOW_PRIVATE_FEEDS;
  await assert.rejects(loadFeedOrLinks(origin), /not on the public internet/);
  await assert.rejects(loadFeedOrLinks(feedUrl), /not on the public internet/);
});
