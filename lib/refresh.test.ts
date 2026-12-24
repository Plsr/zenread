import assert from "node:assert/strict";
import { test } from "node:test";
import { itemGuids, retryDelay } from "./refresh.ts";

const item = (id: string, link: string, title = "") => ({
  id, link, title, date: null, summary: "", content: "",
});
const HOUR = 60 * 60 * 1000;

test("articles are identified by id, then link, then everything else", () => {
  assert.deepEqual(itemGuids([item("a", "/1"), item("", "/2")]), ["a", "/2"]);

  const [one, two] = itemGuids([item("", "", "One"), item("", "", "Two")]);
  assert.notEqual(one, two);
  assert.deepEqual(itemGuids([item("", "", "One")]), [one]);
});

test("an id shared by different articles is not used", () => {
  assert.deepEqual(
    itemGuids([item("same", "/1"), item("same", "/2"), item("b", "/3"), item("b", "/3")]),
    ["/1", "/2", "b", "b"]
  );
  // Nor is a link shared by such articles
  const items = ["One", "Two", ""].map((title) => item("same", "/", title));
  assert.equal(new Set(itemGuids(items)).size, 3);
  for (const [id, title] of [["", ""], ["", "Daily"], ["same", "Daily"]]) {
    const texts = ["a", "b"].map((content) => ({ ...item(id, "", title), content }));
    assert.equal(new Set(itemGuids(texts)).size, 2);
  }
});

test("failing feeds are tried less and less often", () => {
  assert.deepEqual([1, 2, 3, 9].map((n) => retryDelay(n) / HOUR), [1, 2, 4, 24]);
  assert.equal(retryDelay(1, "7200"), 2 * HOUR);
  assert.equal(retryDelay(1, "60"), HOUR);
  assert.equal(retryDelay(1, "99999999"), 24 * HOUR);
  assert.equal(retryDelay(1, "nonsense"), HOUR);
  assert.ok(Math.abs(retryDelay(1, new Date(Date.now() + 3 * HOUR).toUTCString()) - 3 * HOUR) < 2000);
});
