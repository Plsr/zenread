import assert from "node:assert/strict";
import dns from "node:dns/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { LoadError } from "../feeds/LoadError.ts";
import { fetchUrl, isPublicAddress } from "./fetchUrl.ts";

let handler: http.RequestListener;
const server = http.createServer((req, res) => handler(req, res));
let base: string;

before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});
beforeEach(() => {
  process.env.ALLOW_PRIVATE_FEEDS = "true";
});
afterEach(() => mock.restoreAll());

const refused = { name: "Error", message: /not on the public internet/ };

test("tells public from special addresses", () => {
  for (const address of [
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254",
    "172.16.0.1", "172.31.255.255", "192.0.0.1", "192.168.1.1", "198.18.0.1",
    "224.0.0.1", "240.0.0.1", "255.255.255.255",
  ]) {
    assert.equal(isPublicAddress(address, 4), false, address);
  }
  for (const address of [
    "::", "::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "::127.0.0.1",
    "64:ff9b::7f00:1", "64:ff9b:1::1", "100::1", "2001::1", "2001:db8::1",
    "2002:7f00:1::", "3fff::1", "fc00::1", "fd12::1", "fe80::1", "fe80::1%lo0",
    "fec0::1", "ff02::1",
  ]) {
    assert.equal(isPublicAddress(address, 6), false, address);
  }
  for (const address of ["8.8.8.8", "100.128.0.1", "172.32.0.1", "192.0.1.1"]) {
    assert.equal(isPublicAddress(address, 4), true, address);
  }
  for (const address of ["2606:4700:4700::1111", "2a00:1450:4001::1"]) {
    assert.equal(isPublicAddress(address, 6), true, address);
  }
});

test("refuses internal addresses in every spelling", async () => {
  delete process.env.ALLOW_PRIVATE_FEEDS;
  handler = () => assert.fail("a request was made");
  const { port } = new URL(base);

  for (const host of [
    "127.0.0.1", "127.1", "2130706433", "0x7f000001", "0177.0.0.1", "0",
    "localhost", "localhost.", "[::1]", "[::]", "[::ffff:127.0.0.1]",
    "[64:ff9b::127.0.0.1]", "[2002:7f00:1::]", "169.254.169.254",
  ]) {
    await assert.rejects(fetchUrl(`http://${host}:${port}/`), refused, host);
  }
});

test("refuses a name when any of its addresses is internal", async () => {
  delete process.env.ALLOW_PRIVATE_FEEDS;
  mock.method(dns, "lookup", async () => [
    { address: "93.184.215.14", family: 4 },
    { address: "10.0.0.1", family: 4 },
  ]);
  await assert.rejects(fetchUrl("http://feed.test/"), refused);
});

test("connects to the address it checked, resolving once", async () => {
  // feed.test does not exist, so only our answer can lead to the server.
  const lookup = mock.method(dns, "lookup", async () => [
    { address: "127.0.0.1", family: 4 },
  ]);
  handler = (req, res) => res.end(req.headers.host);
  const { port } = new URL(base);
  const { body } = await fetchUrl(`http://feed.test:${port}/`);

  assert.equal(body.toString(), `feed.test:${port}`);
  assert.equal(lookup.mock.callCount(), 1);
});

test("checks the address again after a redirect", async () => {
  handler = (_req, res) => {
    delete process.env.ALLOW_PRIVATE_FEEDS; // from here on, only public
    res.writeHead(302, { location: `${base}/internal` }).end();
  };
  await assert.rejects(fetchUrl(base), refused);
});

test("follows a few redirects, only to http(s)", async () => {
  handler = (req, res) => {
    const left = Number(req.url!.slice(1));
    if (left) res.writeHead(301, { location: `/${left - 1}` });
    res.end("done");
  };
  assert.equal((await fetchUrl(`${base}/5`)).url, `${base}/0`);
  await assert.rejects(fetchUrl(`${base}/6`), /redirects too many times/);

  handler = (_req, res) =>
    res.writeHead(302, { location: "file:///etc/passwd" }).end();
  await assert.rejects(fetchUrl(base), /Only plain http/);
});

test("tells permanent moves from other redirects", async () => {
  const codes: Record<string, number> = { "/a": 301, "/b": 308, "/c": 302, "/d": 301 };
  const next: Record<string, string> = { "/a": "/b", "/b": "/c", "/c": "/d", "/d": "/end" };
  handler = (req, res) => {
    const to = next[req.url!];
    if (to) res.writeHead(codes[req.url!], { location: to });
    res.end();
  };
  const response = await fetchUrl(`${base}/a`);
  assert.equal(response.url, `${base}/end`);
  assert.equal(response.movedTo, `${base}/c`);
  assert.equal((await fetchUrl(`${base}/c`)).movedTo, null);
  assert.equal((await fetchUrl(`${base}/end`)).movedTo, null);
});

test("refuses other schemes and credentials", async () => {
  for (const url of ["file:///etc/passwd", "ftp://a.test/", "nonsense", "http://a:b@a.test/"]) {
    await assert.rejects(fetchUrl(url), /Only plain http/, url);
  }
});

test("returns other statuses and passes request headers on", async () => {
  handler = (req, res) =>
    res
      .writeHead(req.headers["if-none-match"] === '"1"' ? 304 : 429, {
        "retry-after": "60",
        "content-encoding": "gzip",
      })
      .end();
  assert.equal((await fetchUrl(base, { "if-none-match": '"1"' })).status, 304);
  const limited = await fetchUrl(base);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers["retry-after"], "60");
});

test("decompresses, and limits the size after decompression", async () => {
  const send = (encoding: string, body: Buffer) => {
    handler = (_req, res) =>
      res.writeHead(200, { "content-encoding": encoding }).end(body);
  };
  send("gzip", gzipSync("hello"));
  assert.equal((await fetchUrl(base)).body.toString(), "hello");
  send("br", brotliCompressSync("hello"));
  assert.equal((await fetchUrl(base)).body.toString(), "hello");

  const bomb = Buffer.alloc(50 * 1024 * 1024);
  send("gzip", gzipSync(bomb));
  await assert.rejects(fetchUrl(base), /too large/);
  send("identity", bomb);
  await assert.rejects(fetchUrl(base), /too large/);
});

test("gives up on slow servers within 10 seconds", async () => {
  const start = Date.now();
  handler = (req, res) => {
    if (req.url === "/silent") return;
    // Always some progress, never the end.
    const timer = setInterval(() => res.write("x"), 100);
    res.on("close", () => clearInterval(timer));
  };
  const slow = (error: unknown) =>
    error instanceof LoadError && /too long/.test(error.message);
  const resolving = mock.method(dns, "lookup", () => new Promise(() => {}));
  const dnsHangs = assert.rejects(fetchUrl("http://feed.test/"), slow);
  resolving.mock.restore();

  await Promise.all([
    dnsHangs,
    assert.rejects(fetchUrl(`${base}/silent`), slow),
    assert.rejects(fetchUrl(`${base}/drip`), slow),
  ]);
  assert.ok(Date.now() - start < 9_500);
});
