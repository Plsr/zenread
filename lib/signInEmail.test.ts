import assert from "node:assert/strict";
import { test } from "node:test";
import { signInEmail } from "./signInEmail.ts";

test("both versions contain the code", () => {
  const { text, html } = signInEmail("012345");
  assert.match(text, /\b012345\b/);
  assert.match(html, />012345</);
});

test("nothing is loaded from the web", () => {
  assert.doesNotMatch(signInEmail("012345").html, /https?:|src=|url\(|@import/);
});
