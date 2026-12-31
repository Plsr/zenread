import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findQuote,
  indexText,
  overlaps,
  positionOf,
  trimSpan,
  wordEdge,
} from "./articleText.ts";

const text = "One two.\n\nTwo  three two.";
const article = indexText(text);
const quoted = (quote: string, position: number, from = article) => {
  const span = findQuote(from, quote, position);
  return span && [span.start, from.text.slice(span.start, span.end)];
};

test("finds a quote whatever its whitespace", () => {
  assert.deepEqual(quoted("two.\n\nTwo three", 3), [4, "two.\n\nTwo  three"]);
  assert.deepEqual(quoted("two. Two three", 3), [4, "two.\n\nTwo  three"]);
  assert.deepEqual(quoted("two.Two", 3), [4, "two.\n\nTwo"]);
});

test("takes the nearest of equal quotes", () => {
  assert.equal(positionOf(article, 4), 3);
  assert.equal(positionOf(article, 21), 15);
  assert.deepEqual(quoted("two.", 3), [4, "two."]);
  assert.deepEqual(quoted("two.", 15), [21, "two."]);
  assert.deepEqual(quoted("two.", 12), [21, "two."]);
  assert.deepEqual(quoted("two.", 0), [4, "two."]);
  assert.deepEqual(quoted("two.", 9_999), [21, "two."]);
});

test("follows a quote when the article changes", () => {
  const changed = indexText(`A new beginning. ${text}`);
  assert.deepEqual(quoted("Two three", 7, changed), [27, "Two  three"]);
  assert.equal(quoted("Two four", 7, changed), null);
  assert.equal(quoted(" \n", 0), null);
  assert.equal(quoted("a", 0, indexText("")), null);
});

test("trims and compares spans", () => {
  assert.deepEqual(trimSpan(text, { start: 3, end: 10 }), { start: 4, end: 8 });
  assert.equal(trimSpan(text, { start: 8, end: 10 }), null);
  assert.ok(overlaps({ start: 0, end: 3 }, { start: 2, end: 5 }));
  assert.ok(!overlaps({ start: 0, end: 3 }, { start: 3, end: 5 }));
});

test("finds the edges of words, also without spaces", () => {
  const word = (text: string, index: number) =>
    text.slice(wordEdge(text, index, "start"), wordEdge(text, index, "end"));
  assert.equal(word("One “two”, three", 6), "“two”,");
  assert.equal(word("One", 0), "One");
  assert.equal(word("今日は天気がいいです。", 3), "天気");
  assert.equal(word("Read 今日は天気 now", 1), "Read");
});
