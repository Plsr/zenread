import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeRows, parseList } from "./list.ts";

test("reads the address of a list", () => {
  assert.deepEqual(parseList("all"), { channelId: null, folderId: null, showHidden: false });
  assert.deepEqual(parseList("folder-7"), { channelId: null, folderId: 7, showHidden: false });
  assert.deepEqual(parseList("42-hidden"), { channelId: 42, folderId: null, showHidden: true });
  for (const key of ["", "0", "-1", "1.5", "4x", "folder-", "-hidden", "42-hidden-hidden", "9999999999", "All"]) {
    assert.equal(parseList(key), undefined);
  }
});

const rows = (...ids: number[]) =>
  ids.map((id) => ({ id, sort: id, read: false }));
const ids = (page: { rows: { id: number }[] }) => page.rows.map(({ id }) => id);

test("keeps read articles in place only with 'Unread only'", () => {
  const shown = { rows: rows(5, 4, 3), more: false };
  const page = { rows: rows(6, 5, 3), more: false };

  const kept = mergeRows(shown, page, "all");
  assert.deepEqual(ids(kept), [6, 5, 4, 3]);
  assert.deepEqual(kept.rows.map(({ read }) => read), [false, false, true, false]);
  assert.deepEqual(ids(mergeRows(shown, page, false)), [6, 5, 3]);
});

test("keeps a page of articles that were all read", () => {
  const shown = { rows: rows(9, 8), more: true };
  const merged = mergeRows(shown, { rows: rows(7, 6), more: true }, "all");
  assert.deepEqual(ids(merged), [9, 8, 7, 6]);
  assert.deepEqual(merged.rows.map(({ read }) => read), [true, true, false, false]);
  assert.equal(merged.more, true);
});

test("keeps further pages", () => {
  const shown = { rows: rows(6, 5, 4, 3), more: false };
  const merged = mergeRows(shown, { rows: rows(7, 6), more: true }, false);
  assert.deepEqual(ids(merged), [7, 6, 5, 4, 3]);
  assert.equal(merged.more, false);
});

test("starts over rather than leaving a gap", () => {
  const page = { rows: rows(9, 8), more: true };
  assert.equal(mergeRows({ rows: rows(5, 4), more: false }, page, "all"), page);
});

test("drops what was read elsewhere from a list of an earlier visit", () => {
  const [a, b, c] = rows(5, 4, 3);
  const shown = { rows: [a, { ...b, read: true }, c], more: false };
  const merged = mergeRows(shown, { rows: rows(3), more: false }, "read");
  assert.deepEqual(ids(merged), [4, 3]);
});
