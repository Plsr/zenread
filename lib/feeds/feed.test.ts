import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeBody, parseFeed } from "./feed.ts";

const response = (body: string | Buffer, contentType = "application/xml") => ({
  url: "https://site.test/feeds/main.xml",
  movedTo: null,
  status: 200,
  headers: { "content-type": contentType },
  body: Buffer.from(body as string),
});
const parse = (xml: string) => parseFeed(response(xml));

test("RSS 2.0", () => {
  const feed = parse(`<?xml version="1.0"?>
    <rss version="2.0" xmlns:content="x" xmlns:atom="y"><channel>
      <title>Q&amp;amp;A</title>
      <atom:link href="https://site.test/self" rel="self"/>
      <item>
        <title>007</title><guid isPermaLink="false">00123456789012345678901</guid>
        <link>https://site.test/?a=1&#038;b=2</link>
        <pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
        <description>Short &amp;amp; sweet</description>
        <content:encoded><![CDATA[<p>Long &amp; <b>bold</b></p>]]></content:encoded>
      </item>
      <item><title><![CDATA[1.0]]></title><guid>https://site.test/two</guid></item>
      <item><guid>tag:three</guid><link>javascript:alert(1)</link><pubDate>soon</pubDate></item>
    </channel></rss>`);

  assert.equal(feed.title, "Q&A");
  assert.deepEqual(feed.items[0], {
    id: "00123456789012345678901",
    title: "007",
    link: "https://site.test/?a=1&b=2",
    date: new Date("2026-12-01T10:00:00Z"),
    summary: "Short &amp; sweet",
    content: "<p>Long &amp; <b>bold</b></p>",
  });
  assert.equal(feed.items[1]!.title, "1.0");
  assert.equal(feed.items[1]!.link, "https://site.test/two");
  assert.deepEqual(feed.items[2], {
    id: "tag:three", title: "", link: "", date: null, summary: "", content: "",
  });
});

test("Atom", () => {
  const { title, items } = parse(`<feed xmlns="http://www.w3.org/2005/Atom">
    <title type="html">The &lt;em&gt;Feed&lt;/em&gt;</title>
    <link rel="self" href="https://site.test/self"/>
    <entry>
      <id>tag:1</id><title>One</title>
      <link rel="enclosure" href="a.mp3"/><link rel="replies" href="replies"/>
      <link rel="alternate" href="/one"/>
      <updated>2026-12-02T00:00:00Z</updated><published>2026-12-01T00:00:00Z</published>
      <summary>Short</summary>
      <content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>a <b>b</b> c &lt;d<br/></p></div></content>
    </entry>
    <entry><title>Two</title><link href="two"/><summary type="html">&lt;p&gt;Only&lt;/p&gt;</summary></entry>
  </feed>`);

  assert.equal(title, "The Feed");
  assert.equal(items[0]!.id, "tag:1");
  assert.equal(items[0]!.link, "https://site.test/one");
  assert.equal(items[0]!.date?.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(items[0]!.summary, "Short");
  assert.match(items[0]!.content, /<p>a <b>b<\/b> c &lt;d<br><\/p>/);
  assert.equal(items[1]!.link, "https://site.test/feeds/two");
  assert.equal(items[1]!.content, "<p>Only</p>");
});

test("Atom text is HTML only if it says so or looks like it", () => {
  const content = (attributes: string, value: string) =>
    parse(`<feed><entry><content ${attributes}>${value}</content></entry></feed>`)
      .items[0]!.content;

  assert.equal(content('type="text"', "a &lt;b&gt;c&lt;/b&gt;"), "a &lt;b&gt;c&lt;/b&gt;");
  assert.equal(content("", "use List&lt;T&gt; &amp;amp; go"), "use List&lt;T&gt; &amp;amp; go");
  assert.equal(content("", "&lt;p&gt;x&lt;/p&gt;"), "<p>x</p>");
  assert.equal(content('type="html"', "x &lt;i&gt; y"), "x <i> y");
});

test("RSS 1.0 (RDF)", () => {
  const { title, items } = parse(`<rdf:RDF xmlns:rdf="r" xmlns="p" xmlns:dc="d">
    <channel rdf:about="https://site.test/"><title>Old</title><items/></channel>
    <item rdf:about="https://site.test/1"><title>First</title>
      <link>https://site.test/1</link><dc:date>2026-12-01T00:00:00Z</dc:date>
      <description>Text</description></item>
    <item rdf:about="https://site.test/2"><title>Second</title></item>
  </rdf:RDF>`);

  assert.equal(title, "Old");
  assert.deepEqual(items.map((i) => i.id), ["https://site.test/1", "https://site.test/2"]);
  assert.equal(items[0]!.link, "https://site.test/1");
  assert.equal(items[0]!.date?.getUTCFullYear(), 2026);
  assert.equal(items[0]!.content, "Text");
});

test("goes by the document, not the content type", () => {
  const rss = "<rss><channel><title>T</title></channel></rss>";
  assert.deepEqual(parseFeed(response(rss, "text/html")).items, []);
  for (const body of ["", "hello", "<html><body>hi</body></html>", "<rss/>"]) {
    assert.throws(() => parse(body), /not an RSS or Atom feed/);
  }
});

test("character sets", () => {
  const decode = (body: Buffer, type?: string) => decodeBody(response(body, type));
  const latin = (label: string) =>
    Buffer.from(`<?xml version="1.0" encoding="${label}"?><t>caf\xe9</t>`, "latin1");

  assert.match(decode(latin("ISO-8859-1")), /café/);
  assert.match(decode(latin("x"), "text/xml; charset=iso-8859-1"), /café/);
  assert.match(decode(Buffer.from("<meta charset=latin1>caf\xe9", "latin1"), "text/html"), /café/);
  assert.equal(decode(Buffer.from("café"), "text/xml; charset=nonsense"), "café");
  assert.equal(decode(Buffer.from("\ufeffcafé", "utf16le"), "text/xml; charset=utf-8"), "café");
  assert.match(decode(Buffer.from('<?xml version="1.0" encoding="utf-16"?>café')), /café/);
  assert.equal(
    decode(Buffer.from([0x93, 0xfa, 0x96, 0x7b]), "text/xml; charset=Shift_JIS"),
    "日本"
  );
});

test("removes characters Postgres refuses", () => {
  const bad = "a\0b&#0;c&#xD800;d";
  const { title, items } = parse(
    `<rss><channel><title>${bad}</title><item rdf:about="${bad}"><title>${bad}</title>
     <description>${bad}&amp;#0;</description></item></channel></rss>`
  );
  const strings = [title, items[0]!.id, items[0]!.title, items[0]!.content, items[0]!.summary];
  for (const value of strings) {
    assert.match(value, /^ab.*d/u);
    assert.ok(!value.includes("\0") && value.isWellFormed());
  }
  // Cut in the middle of a character
  const long = parse(`<rss><channel><title>${"a".repeat(999)}\u{1F600}</title></channel></rss>`);
  assert.ok(long.title.isWellFormed());
});

test("keeps the newest 500 articles, whatever the order", () => {
  const ids = (dates: (number | null)[]) =>
    parse(
      `<rss><channel>${dates
        .map((day, i) => `<item><guid>${i}</guid>${day === null ? "" : `<pubDate>${new Date(day * 864e5).toUTCString()}</pubDate>`}</item>`)
        .join("")}</channel></rss>`
    ).items.map((item) => Number(item.id));
  const days = Array.from({ length: 600 }, (_, i) => 10_000 + i);
  const range = (from: number) => Array.from({ length: 500 }, (_, i) => from + i);

  assert.deepEqual(ids(days), range(100)); // oldest first
  assert.deepEqual(ids(days.toReversed()), range(0)); // newest first
  assert.deepEqual(ids(days.map(() => null)), range(0)); // no dates: feed order
  assert.deepEqual(ids(days.map((day, i) => (i === 599 ? null : day))), range(100));
  assert.deepEqual(ids(days.map((day, i) => (i < 50 ? null : day))), range(100));
});

test("ignores impossible dates", () => {
  const { items } = parse(
    "<rss><channel><item><dc:date>0001-01-01T00:00:00Z</dc:date></item></channel></rss>"
  );
  assert.equal(items[0]!.date, null);
});

test("hostile documents neither expand nor block", () => {
  const start = Date.now();
  assert.throws(() => parse("<rss>".repeat(1_000_000)), /too complex/);
  assert.throws(() => parse(`<rss>${"<br/>".repeat(1_000_000)}</rss>`), /too complex/);
  assert.equal(
    parse(`<rss><channel>${"<item/>".repeat(100_000)}</channel></rss>`).items.length,
    500
  );
  const { items } = parse(`<!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]>
    <rss><channel><item><title>&x;</title></item></channel></rss>`);
  assert.equal(items[0]!.title, "&x;");
  assert.ok(Date.now() - start < 5_000);
});

test("siteUrl is the website, or the feed's server if the feed does not say", () => {
  const siteUrl = (xml: string) =>
    parseFeed({
      url: "https://feeds.test/a/feed.xml",
      movedTo: null,
      status: 200,
      headers: {},
      body: Buffer.from(xml),
    }).siteUrl;

  assert.equal(
    siteUrl(`<rss><channel><atom:link href="https://feeds.test/a/feed.xml" rel="self"/>
      <link>https://blog.test/me</link></channel></rss>`),
    "https://blog.test/me"
  );
  assert.equal(
    siteUrl('<feed><link rel="self" href="/f"/><link href="https://blog.test/"/></feed>'),
    "https://blog.test/"
  );
  assert.equal(siteUrl("<rss><channel><title>A</title></channel></rss>"), "https://feeds.test/");
});
