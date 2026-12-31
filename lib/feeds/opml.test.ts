import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_OPML_BYTES, parseOpml, toOpml } from "./opml.ts";

const opml = (body: string, declaration = "") =>
  `${declaration}<opml version="1.0"><head><title>Mine</title></head><body>${body}</body></opml>`;
const parse = (body: string) => parseOpml(Buffer.from(opml(body)));

test("reads feeds with their folders", () => {
  assert.deepEqual(
    parse(`
      <outline text="Top" type="rss" xmlUrl="https://a.example/feed" htmlUrl="https://a.example"/>
      <outline text="Tech" title="Tech">
        <outline text="B" xmlUrl="https://b.example/feed"></outline>
        <outline text="Web">
          <outline text="C" xmlUrl="https://c.example/feed"/>
        </outline>
        <outline text="Empty folder"/>
        <outline text="D" xmlUrl="https://d.example/feed"/>
      </outline>
      <outline><outline text="E" xmlUrl="https://e.example/feed"/></outline>`),
    [
      { title: "Top", url: "https://a.example/feed", folder: [] },
      { title: "B", url: "https://b.example/feed", folder: ["Tech"] },
      { title: "C", url: "https://c.example/feed", folder: ["Tech", "Web"] },
      { title: "D", url: "https://d.example/feed", folder: ["Tech"] },
      { title: "E", url: "https://e.example/feed", folder: [] },
    ]
  );
});

test("copes with sloppy exporters", () => {
  assert.deepEqual(
    parse(`
      <OUTLINE TEXT="Upper" XMLURL="https://a.example/feed"/>
      <outline title="Title wins" text="Text" xmlURL=" https://b.example/feed "/>
      <outline xmlurl="https://c.example/feed"/>
      <outline text="Q&amp;A &#8211; &quot;news&quot;" xmlUrl="https://d.example/?a=1&amp;b=2"/>
      <outline text="Raw & sign" xmlUrl="https://e.example/?a=1&copy=2"/>
      <outline text="No address" type="rss"/>
      <outline text="Unclosed" xmlUrl="https://f.example/feed">`).map(
      ({ title, url }) => [title, url]
    ),
    [
      ["Upper", "https://a.example/feed"],
      ["Title wins", "https://b.example/feed"],
      ["", "https://c.example/feed"],
      ["Q&A – \"news\"", "https://d.example/?a=1&b=2"],
      ["Raw & sign", "https://e.example/?a=1&copy=2"],
      ["No address", ""],
      ["Unclosed", "https://f.example/feed"],
    ]
  );
});

test("reads the declared encoding", () => {
  const body = '<outline text="Café" xmlUrl="https://a.example/feed"/>';
  for (const [declared, bytes] of [
    ["ISO-8859-1", "latin1"],
    ["UTF-8", "utf8"],
  ] as const) {
    const file = opml(body, `<?xml version="1.0" encoding="${declared}"?>`);
    assert.equal(parseOpml(Buffer.from(file, bytes))[0]!.title, "Café", declared);
  }
  const utf16 = Buffer.from(`\ufeff${opml(body)}`, "utf16le");
  assert.equal(parseOpml(utf16)[0]!.title, "Café");
});

test("refuses other and hostile files", () => {
  assert.throws(() => parseOpml(Buffer.from("")), /not an OPML file/);
  assert.throws(() => parseOpml(Buffer.from("<rss></rss>")), /not an OPML file/);
  assert.throws(() => parseOpml(Buffer.from([0x89, 0x50, 0, 1])), /not an OPML/);
  assert.throws(() => parseOpml(Buffer.alloc(MAX_OPML_BYTES + 1)), /too large/);
  assert.throws(() => parse('<outline text="a">'.repeat(50_000)), /too many nested/);
});

test("reads a long list without closing tags", () => {
  const list = Array.from(
    { length: 900 },
    (_, i) => `<outline text="${i}" xmlUrl="https://a.example/${i}">`
  );
  const found = parse(list.join(""));
  assert.equal(found.length, 900);
  assert.deepEqual(found[899]!.folder, []);
});

test("does not expand entities or load external ones", () => {
  const file = opml(
    '<outline text="&b;&x;" xmlUrl="https://a.example/feed"/>',
    `<!DOCTYPE opml [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;"><!ENTITY x SYSTEM "file:///etc/passwd">]>`
  );
  assert.equal(parseOpml(Buffer.from(file))[0]!.title, "&b;&x;");
});

test("an export reads back as the same list", () => {
  const channels = [
    { name: "Plain", url: "https://a.example/feed" },
    { name: `<b>"Q" & 'A'</b> &amp; \`x\``, url: "https://b.example/?a=1&b=%22'<x>" },
    { name: "日本語 🎉 שלום", url: "https://c.example/f\u00e9ed" },
  ];
  assert.deepEqual(
    parseOpml(Buffer.from(toOpml(channels))),
    channels.map(({ name, url }) => ({ title: name, url, folder: [] }))
  );
  assert.deepEqual(parseOpml(Buffer.from(toOpml([]))), []);
});

test("an export keeps the folders", () => {
  const feed = (name: string, folder?: string) => ({
    name,
    url: `https://${name}.example/`,
    folder,
  });
  const channels = [feed("a", "News & <b>"), feed("b", "News & <b>"), feed("c", "Tech"), feed("d")];
  assert.deepEqual(
    parseOpml(Buffer.from(toOpml(channels))).map(({ title, folder }) => [title, ...folder]),
    [["a", "News & <b>"], ["b", "News & <b>"], ["c", "Tech"], ["d"]]
  );
});

test("an export leaves out characters that XML forbids", () => {
  const file = toOpml([{ name: "a\0b\x1bc\ud800d", url: "https://a.example/" }]);
  assert.match(file, /text="abcd"/);
});
