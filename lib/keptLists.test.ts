import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { keptLists, type ListContent } from "./keptLists.ts";
import type { ListDetails } from "./types.ts";

const list = (
  feeds: number[],
  ids: number[],
  { unreadOnly = false, more = false } = {}
): ListContent => ({
  details: {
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
    leftOut: "",
  },
});

const details = (listId: string): ListDetails => {
  const content = keptLists.get("v", listId);
  assert.ok(content && "details" in content);
  return content.details;
};
const ids = (listId: string) => details(listId).page.rows.map(({ id }) => id);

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
  keptLists.change(5, { read: true });
  assert.deepEqual(details("all").page.rows.map(({ read }) => read), [false, true]);
  assert.equal(details("all").hasUnread, true);
  assert.equal(details("1").hasUnread, false);
});

test("corrects an outdated answer about unread articles", () => {
  const content = list([1], [5]);
  assert.ok("details" in content);
  content.details.page.rows[0].read = true;
  keptLists.set("v", "1", content);
  assert.equal(details("1").hasUnread, false);

  content.details.page.rows[0].read = false;
  keptLists.set("v", "1", { details: { ...content.details, hasUnread: false } });
  assert.equal(details("1").hasUnread, true);
});

test("leaves read articles out of 'Unread only' until they are unread again", () => {
  keptLists.set("v", "1", list([1], [6, 5], { unreadOnly: true }));
  keptLists.change(6, { read: true });
  assert.deepEqual(ids("1"), [5]);
  keptLists.change(6, { read: false });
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
  assert.equal(details("1").page.more, true);
});

test("shows a saved article as saved and forgets the saved list", () => {
  keptLists.set("v", "1", list([1], [5]));
  keptLists.set("v", "saved", { saved: [] });
  keptLists.change(5, { saved: true });
  assert.equal(details("1").page.rows[0].saved, true);
  assert.equal(keptLists.get("v", "saved"), undefined);
});
