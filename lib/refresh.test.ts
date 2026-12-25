import assert from "node:assert/strict";
import { test } from "node:test";
import { fitting, itemGuids, retryDelay } from "./refresh.ts";

const item = (id: string, link: string, title = "") => ({
  id, link, title, date: null, summary: "", content: "",
});
const HOUR = 60 * 60 * 1000;

test("articles are identified by id, then link, then title and date", () => {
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

test("an edited text is the same article if title and date tell it apart", () => {
  const guid = (date: Date | null, content: string, others: string[] = []) =>
    itemGuids([content, ...others].map((text) => ({ ...item("", "", "Daily"), date, content: text })))[0];
  const day = new Date("2026-12-01");

  assert.equal(guid(day, "a"), guid(day, "b"));
  assert.notEqual(guid(null, "a"), guid(null, "b"));
  assert.notEqual(guid(day, "a", ["b"]), guid(day, "b", ["a"]));
});

test("failing feeds are tried less and less often", () => {
  assert.deepEqual([1, 2, 3, 9].map((n) => retryDelay(n) / HOUR), [1, 2, 4, 24]);
  assert.equal(retryDelay(1, "7200"), 2 * HOUR);
  assert.equal(retryDelay(1, "60"), HOUR);
  assert.equal(retryDelay(1, "99999999"), 24 * HOUR);
  assert.equal(retryDelay(1, "nonsense"), HOUR);
  assert.ok(Math.abs(retryDelay(1, new Date(Date.now() + 3 * HOUR).toUTCString()) - 3 * HOUR) < 2000);
});

test("stores what fits, and always what does not grow", () => {
  assert.deepEqual(fitting([4, 4, 4, 1], [-1, -1, -1, -1], 9), [true, true, false, true]);
  assert.deepEqual(fitting([4, 9, 3], [-1, 9, 5], 5), [true, true, true]);
  // Without any room, not even an empty article is new
  assert.deepEqual(fitting([0, 2, 3], [-1, 2, 2], -1), [false, true, false]);
});
