import assert from "node:assert/strict";
import { test } from "node:test";
import { moveFeed } from "./moveFeed.ts";
import type { Sidebar, SidebarFeed } from "./types.ts";

const feed = (id: number, unread: number): SidebarFeed => ({
  id,
  unread,
  name: `Feed ${id}`,
  icon: "",
  warning: "",
  inAll: true,
  hideAfterDays: null,
});
const folder = (id: number, feeds: SidebarFeed[]) => ({
  id,
  feeds,
  name: `Folder ${id}`,
  unread: feeds.reduce((sum, { unread }) => sum + unread, 0),
  warning: "",
  collapsed: false,
});
const sidebar = {
  folders: [folder(1, [feed(1, 5), feed(4, 2)]), folder(2, [])],
  feeds: [feed(2, 1), feed(3, 0)],
};
const summary = ({ folders, feeds }: Pick<Sidebar, "folders" | "feeds">) => [
  ...folders.map(({ feeds, unread }) => [feeds.map(({ id }) => id), unread]),
  feeds.map(({ id }) => id),
];

test("moves a feed into a folder, in order, with its unread count", () => {
  const moved = moveFeed(sidebar, { id: 2, folderId: 1 });
  assert.deepEqual(summary(moved), [[[1, 2, 4], 8], [[], 0], [3]]);
});

test("moves a feed from one folder to another", () => {
  const moved = moveFeed(sidebar, { id: 1, folderId: 2 });
  assert.deepEqual(summary(moved), [[[4], 2], [[1], 5], [2, 3]]);
});

test("moves a feed out of its folder", () => {
  const moved = moveFeed(sidebar, { id: 1, folderId: null });
  assert.deepEqual(summary(moved), [[[4], 2], [[], 0], [1, 2, 3]]);
});

test("keeps everything if the feed or the folder is gone", () => {
  assert.deepEqual(moveFeed(sidebar, { id: 9, folderId: 1 }), sidebar);
  assert.deepEqual(moveFeed(sidebar, { id: 1, folderId: 9 }), sidebar);
});
