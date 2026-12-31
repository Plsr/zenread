import assert from "node:assert/strict";
import { test } from "node:test";
import { itemGuids } from "./itemGuids.ts";

const item = (id: string, link: string, title = "") => ({
  id, link, title, date: null, summary: "", content: "",
});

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
  for (const [id, title] of [["", ""], ["", "Daily"], ["same", "Daily"]] as const) {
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
