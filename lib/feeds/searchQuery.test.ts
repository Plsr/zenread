import assert from "node:assert/strict";
import { test } from "node:test";
import { makeExcerpt, parseQuery } from "./searchQuery.ts";

const mark = (text: string, query: string) =>
  makeExcerpt(text, true, parseQuery(query)).replace(/\u0001(.*?)\u0002/g, "[$1]");

test("splits a query into words", () => {
  assert.deepEqual(parseQuery(' (frost), C++ "東京" C#! -hive & * \0 '), {
    literal: ["C++", "東京", "C#"],
    other: ["frost", "hive"],
  });
});

test("marks the matches", () => {
  assert.equal(mark("Beehives and a Hive, archive", "hive"), "Beehives and a [Hive], archive");
  assert.equal(mark("今日は東京で会議", "東京"), "今日は[東京]で会議");
  assert.equal(mark("Learn C++ or C#", "c++"), "Learn [C++] or C#");
  assert.equal(mark("a.b (x) axb", "a.b"), "[a.b] (x) axb");
});

test("cuts at words", () => {
  const text = makeExcerpt(`tial ${"word ".repeat(100)}`, false, parseQuery("x"));
  assert.match(text, /^…word .* word…$/);
  assert.ok(text.length < 225);
});
