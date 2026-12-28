import { db, transaction } from "@/lib/db";
import type { List } from "@/lib/list";

const PAGE = 100;

// Pass the last article shown to get the ones after it.
export const listItems = async (
  userId: string,
  list: List,
  unreadOnly: boolean,
  mutedIds: number[],
  after?: { id: number; sort: number }
) => {
  const items = await db.items.list(userId, list, unreadOnly, mutedIds, PAGE + 1, after);
  return { items: items.slice(0, PAGE), more: items.length > PAGE };
};

// For "Mark all as read": the highest article id of each subscription in the
// list, and whether anything in it is unread. Also how many articles are hidden
// for their age and for a muted word.
export const getNewest = async (
  userId: string,
  list: List,
  unreadOnly: boolean,
  mutedIds: number[]
) => {
  const rows = await db.items.newest(userId, list, unreadOnly, mutedIds);
  return {
    newest: rows.map((row): [number, number] => [row.id, row.newest]),
    hasUnread: rows.some((row) => row.unread),
    old: rows.reduce((sum, row) => sum + row.old, 0),
    muted: rows.reduce((sum, row) => sum + row.muted, 0),
  };
};

export const listSavedItems = (userId: string) => db.items.listSaved(userId);

export const findItem = async (userId: string, itemId: number) => {
  // Ids come from the URL; Postgres raises an error for anything else.
  if (!Number.isInteger(itemId) || Math.abs(itemId) > 2 ** 31 - 1) return;

  return db.items.find(userId, itemId);
};

export const setRead = (userId: string, itemId: number, read: boolean) =>
  db.itemStates.setRead(userId, itemId, read);

// Unsaving an article of a feed the user no longer follows makes it unavailable,
// so without confirmed, this changes nothing and returns "unconfirmed".
export const setSaved = (
  userId: string,
  itemId: number,
  saved: boolean,
  confirmed: boolean
) =>
  transaction(async (tx): Promise<"done" | "gone" | "unconfirmed" | "full"> => {
    // Locked, so that the subscription cannot end in between.
    if (!saved && !confirmed && !(await tx.channels.lockForItem(userId, itemId))) {
      return "unconfirmed";
    }
    // Waits for a clean-up that may be deleting this article, and makes the
    // next one wait: a DELETE would not notice that it was saved meanwhile.
    await tx.feeds.lockForItem(itemId);
    if (saved) {
      // After the feed, in the same order as addChannel.
      await tx.users.lock(userId);
      if (!(await tx.items.hasRoomToSave(userId, itemId))) return "full";
    }
    return (await tx.itemStates.setSaved(userId, itemId, saved)) ? "done" : "gone";
  });

// Pass what getNewest returned with the list the user saw: ids only grow within
// a feed, so articles that arrived since stay unread, whatever their date.
// Hidden articles stay unread too, unless the list showed them.
export const markAllRead = (
  userId: string,
  newest: [number, number][],
  showHidden: boolean,
  mutedIds: number[]
) => db.itemStates.markAllRead(userId, newest, showHidden, mutedIds);
