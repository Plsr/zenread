import assert from "node:assert/strict";
import { test } from "node:test";
import { displayDate, feedName, textDirection } from "./display.ts";

test("a feed without a name shows its host", () => {
  assert.equal(feedName({ name: "Blog", url: "https://example.com/feed" }), "Blog");
  assert.equal(feedName({ name: "", url: "https://example.com/feed" }), "example.com");
  assert.equal(feedName({ name: null, url: "https://example.com/feed" }), "example.com");
});

test("dates have a label, or are missing", () => {
  assert.equal(displayDate(null), null);
  assert.equal(displayDate(new Date(2026, 11, 5, 12))?.label, "5 Dec 2026");
});

test("the direction of a text goes by most of its letters", () => {
  assert.equal(textDirection("<p>By John</p><p>שלום לכולם וברוכים הבאים</p>"), "rtl");
  assert.equal(textDirection("<p>שלום</p><p>is a Hebrew greeting</p>"), "ltr");
  assert.equal(textDirection("<p>שלום לכם</p><code>const greeting = 1</code>"), "rtl");
  assert.equal(textDirection("<p>123</p>"), "ltr");
});
