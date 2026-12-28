import assert from "node:assert/strict";
import { test } from "node:test";
import { findTeaser } from "./teaser.ts";

const SENTENCE = "The committee met on Tuesday, and it talked at length about bees. ";
const PARAGRAPH = `<p>${SENTENCE.repeat(10)}</p>`;

test("a text that says there is more is a teaser", () => {
  for (const html of [
    `${PARAGRAPH}<p>And then…</p>`,
    `${PARAGRAPH}<p>And then [&hellip;]</p>`,
    `${PARAGRAPH}<p>And then [...]</p>`,
    `${PARAGRAPH}<p><a href="https://example.com/1">Read more</a></p>`,
    `${PARAGRAPH}<p><a href="https://example.com/1">Continue reading <b>Bees</b> →</a></p>`,
    `${PARAGRAPH}<p>And then… <a href="https://example.com/1">more</a></p>`,
    `${PARAGRAPH}<p><a href="https://example.com/1">Weiterlesen</a></p>`,
    `${PARAGRAPH}<p>“And then…”</p>`,
    `${PARAGRAPH}<p>And then [&#8230;]</p><p>The post <a href="https://example.com/1">Bees</a> appeared first on <a href="https://example.com">Blog</a>.</p>`,
  ]) {
    assert.equal(findTeaser(html), "cut", html.slice(PARAGRAPH.length));
  }
});

test("a short text could be one", () => {
  assert.equal(findTeaser(`<p>${SENTENCE}</p>`), "short");
  assert.equal(findTeaser(`<img src="https://example.com/a.png"><p>${SENTENCE}</p>`), "short");
});

test("no text at all", () => {
  assert.equal(findTeaser(""), "empty");
  assert.equal(findTeaser("<p> <br></p>"), "empty");
});

test("anything else is a whole article", () => {
  for (const html of [
    PARAGRAPH,
    `${PARAGRAPH}<p><a href="https://example.com/2">More bees</a></p>`,
    `${PARAGRAPH}<p>The post <a href="https://example.com/1">Bees</a> appeared first on <a href="https://example.com">Blog</a>.</p>`,
    `${PARAGRAPH}<p>And so on...</p><p>The post <a href="https://example.com/1">Bees</a> appeared first on <a href="https://example.com">Blog</a>.</p><p dir="ltr">More tomorrow.</p>`,
    `${PARAGRAPH.repeat(5)}<p>And so on...</p>`,
    `${PARAGRAPH.repeat(5)}<p><a href="https://example.com/2">Read more</a> about wasps</p>`,
    `${PARAGRAPH}<p><a href="https://example.com/2">Read more</a> about wasps</p>`,
    `${PARAGRAPH}<p><a href="https://example.com/2">Read more about wasps</a></p>`,
    `${PARAGRAPH}<p><a href="https://example.com/2">Learn more about wasps</a></p>`,
    `${PARAGRAPH}<p><a href="https://example.com/a.png">View full size</a></p>`,
    `${PARAGRAPH}<p><a href="https://example.com/2">Пчёлы: read more</a></p>`,
    `${PARAGRAPH}<p><a href="https://example.com/2">more</a> пчёл</p>`,
    `${PARAGRAPH}<p>Then call log(...)</p>`,
    `${PARAGRAPH}<p>Then look at items[...]</p>`,
    `<p>The post <a href="https://example.com/2">Wasps</a> is good.</p>${PARAGRAPH}<p>It first appeared on <a href="https://example.com">Blog</a>.</p>`,
    `${PARAGRAPH.repeat(100)}<p>And so on...</p>`,
    '<img src="https://example.com/comic.png">',
    `<p>${SENTENCE}</p><iframe src="https://www.youtube.com/embed/1"></iframe>`,
    "<pre>npm test</pre>",
  ]) {
    assert.equal(findTeaser(html), null, html.slice(-100));
  }
});

test("a hostile text does not block the server", () => {
  const start = performance.now();
  for (const part of ["<p>The post <a ", "<a ", ". ", "<", "…)"]) {
    findTeaser(part.repeat(Math.floor(20_000 / part.length)));
  }
  assert.ok(performance.now() - start < 500);
});
