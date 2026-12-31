import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { keptLists, report } from "./keptLists.ts";
import type { FeedsView } from "./types.ts";

const list = (
  feeds: number[],
  ids: number[],
  { unreadOnly = false, more = false } = {}
): FeedsView => ({
  kind: "feeds",
  title: "",
  page: {
    rows: ids.map((id) => ({
      id,
      sort: id,
      read: false,
      saved: false,
      title: "",
      excerpt: "",
      date: null,
      feedName: "",
    })),
    more,
    scope: "",
  },
  newest: feeds.map((feed): [number, number] => [feed, 1]),
  hasUnread: true,
  old: 0,
  muted: 0,
  showCounts: true,
  showHidden: false,
  unreadOnly,
  emptyMessage: "",
  problem: null,
});

const get = (listId: string): FeedsView => {
  const list = keptLists.get("v", listId);
  assert.ok(list?.kind === "feeds");
  return list;
};
const ids = (listId: string) => get(listId).page.rows.map(({ id }) => id);

beforeEach(() => keptLists.forgetAll());

test("keeps nothing for another user or other settings", () => {
  keptLists.set("v", "1", list([1], [5]));
  assert.equal(keptLists.get("w", "1"), undefined);
  keptLists.set("w", "2", list([2], [6]));
  assert.equal(keptLists.get("v", "1"), undefined);
  assert.equal(keptLists.get("w", "1"), undefined);
});

test("marks an article as read in every list", () => {
  keptLists.set("v", "all", list([1, 2], [6, 5]));
  keptLists.set("v", "1", list([1], [5]));
  report(5, { read: true });
  assert.deepEqual(get("all").page.rows.map(({ read }) => read), [false, true]);
  assert.equal(get("all").hasUnread, true);
  assert.equal(get("1").hasUnread, false);
});

test("corrects an outdated answer about unread articles", () => {
  const first = list([1], [5]);
  const rows = first.page.rows.map((row) => ({ ...row, read: true }));
  keptLists.set("v", "1", { ...first, page: { ...first.page, rows } });
  assert.equal(get("1").hasUnread, false);

  keptLists.set("v", "1", { ...first, hasUnread: false });
  assert.equal(get("1").hasUnread, true);
});

test("leaves read articles out of 'Unread only' until they are unread again", () => {
  keptLists.set("v", "1", list([1], [6, 5], { unreadOnly: true }));
  report(6, { read: true });
  assert.deepEqual(ids("1"), [5]);
  report(6, { read: false });
  assert.deepEqual(ids("1"), [6, 5]);
});

test("forgets the lists that 'Mark all as read' changes", () => {
  keptLists.set("v", "all", list([1, 2], [6, 5]));
  keptLists.set("v", "1", list([1], [5]));
  keptLists.set("v", "2", list([2], [6]));
  keptLists.forgetRelated([[1, 5]]);
  assert.equal(keptLists.get("v", "all"), undefined);
  assert.equal(keptLists.get("v", "1"), undefined);
  assert.deepEqual(ids("2"), [6]);
});

test("starts with one page", () => {
  keptLists.set("v", "1", list([1], Array.from({ length: 150 }, (_, i) => 150 - i)));
  assert.equal(ids("1").length, 100);
  assert.equal(get("1").page.more, true);
});

test("shows a saved article as saved and forgets the saved list", () => {
  keptLists.set("v", "1", list([1], [5]));
  keptLists.set("v", "saved", { kind: "saved", articles: [] });
  report(5, { saved: true });
  assert.equal(get("1").page.rows[0]?.saved, true);
  assert.equal(keptLists.get("v", "saved"), undefined);
});
