import assert from "node:assert/strict";
import { test } from "node:test";
import { signInEmail, welcomeEmail } from "./emails.ts";

test("both versions contain the code", () => {
  const { text, html } = signInEmail("012345");
  assert.match(text, /\b012345\b/);
  assert.match(html, />012345</);
});

test("nothing is loaded from the web", () => {
  assert.doesNotMatch(signInEmail("012345").html, /https?:|src=|url\(|@import/);
  assert.doesNotMatch(welcomeEmail("https://a.example/login").html, /src=|url\(|@import/);
});

test("both versions of the welcome mail link to the sign-in page", () => {
  const { text, html } = welcomeEmail("https://a.example/login");
  assert.match(text, /^https:\/\/a\.example\/login$/m);
  assert.match(html, /href="https:\/\/a\.example\/login"/);
});
