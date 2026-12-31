import type { FeedsView, Newest, SavedView } from "./types.ts";

export type KeptList = FeedsView | SavedView;
export type Change = { read?: boolean; saved?: boolean };

const PAGE = 100; // as many as the server sends first

// The lists opened since the page was loaded, only in the browser's memory.
let lists = new Map<string, KeptList>();
let version = "";
const listeners = new Set<(id: number, change: Change) => void>();

// The server's answer may be older than what was read since.
const withUnread = (list: KeptList): KeptList =>
  list.kind === "saved"
    ? list
    : {
        ...list,
        hasUnread: list.page.rows.some((row) => !row.read) || (list.page.more && list.hasUnread),
      };

export const changeRows = <Row extends { id: number }>(rows: Row[], id: number, change: Change) =>
  rows.map((row) => (row.id === id ? { ...row, ...change } : row));

// A change to an article that lists show at once: the server only sends their
// first page again, so rows after it depend on this.
export const report = (id: number, change: Change) => {
  if (change.saved !== undefined) lists.delete("saved");
  for (const [listId, list] of lists) {
    if (list.kind !== "feeds" || !list.page.rows.some((row) => row.id === id)) continue;
    const rows = changeRows(list.page.rows, id, change);
    lists.set(listId, withUnread({ ...list, page: { ...list.page, rows } }));
  }
  listeners.forEach((listener) => listener(id, change));
};

// Returns how to stop listening.
export const onReport = (listener: (id: number, change: Change) => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const keptLists = {
  set: (current: string, listId: string, list: KeptList) => {
    if (version !== current) lists = new Map();
    version = current;
    lists.set(listId, withUnread(list));
  },

  // As the server would send it: without further pages, and with "Unread only"
  // without the articles read since.
  get: (current: string, listId: string): KeptList | undefined => {
    const list = version === current ? lists.get(listId) : undefined;
    if (list?.kind !== "feeds") return list;
    const rows = list.page.rows.filter((row) => !list.unreadOnly || !row.read);
    const more = list.page.more || rows.length > PAGE;
    return { ...list, page: { ...list.page, rows: rows.slice(0, PAGE), more } };
  },

  // Those with a feed in common with this list, after "Mark all as read".
  forgetRelated: (newest: Newest) => {
    const feeds = new Set(newest.map(([feed]) => feed));
    for (const [listId, list] of lists) {
      if (list.kind === "feeds" && list.newest.some(([feed]) => feeds.has(feed))) {
        lists.delete(listId);
      }
    }
  },

  // For a change that is under way: the list may be opened before it is done.
  forgetSaved: () => {
    lists.delete("saved");
  },

  forgetAll: () => {
    lists.clear();
  },
};
