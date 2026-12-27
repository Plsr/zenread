import { type Db, db, type Stream, transaction } from "@/lib/db";
import { fitting } from "@/lib/feeds/fitting";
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

// Ids for phone apps, newest first, from below `before`.
export const listItemIds = (
  userId: string,
  stream: Stream,
  options: { unreadOnly: boolean; since: number; before: number; limit: number },
  mutedIds: number[]
) => db.items.listIds(userId, stream, options, mutedIds);

// Leaves out the older ones after `maxBytes` of articles.
export const findItems = (userId: string, ids: number[], maxBytes: number) =>
  db.items.listByIds(userId, ids, maxBytes);

export const listSavedItems = (userId: string) => db.items.listSaved(userId);

// Ids come from the browser; Postgres raises an error for anything else.
const isId = (id: number) => Number.isInteger(id) && Math.abs(id) <= 2 ** 31 - 1;

export const findItem = async (userId: string, itemId: number) => {
  if (isId(itemId)) return db.items.find(userId, itemId);
};

// The text from the article's own page, if any reader has asked for it before,
// and what is needed to extract it. Undefined if the user cannot open the article.
export const findFullText = async (userId: string, itemId: number) => {
  if (isId(itemId)) return db.items.findFullText(userId, itemId);
};

// Keeps the text for every reader of the feed, if there is room.
export const storeFullText = async (itemId: number, html: string, baseUrl: string) => {
  if (!(await db.storage.isFull())) await db.items.setFullText(itemId, html, baseUrl);
};

export const setRead = (userId: string, itemId: number, read: boolean) =>
  db.itemStates.setRead(userId, itemId, read);

// Which of these articles the user has no room to save, not counting those that
// are saved already. Lock the feeds first, in the same order as addChannel.
const withoutRoom = async (tx: Db, userId: string, itemIds: number[]) => {
  await tx.users.lock(userId);
  const items = await tx.items.sizesToSave(userId, itemIds);
  const fits = fitting(
    items.map((item) => item.size),
    items.map(() => -1),
    items[0]?.room ?? 0
  );
  return items.filter((_, i) => !fits[i]).map((item) => item.id);
};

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
    await tx.feeds.lockForItems([itemId]);
    if (saved && (await withoutRoom(tx, userId, [itemId])).length > 0) return "full";
    return (await tx.itemStates.setSaved(userId, itemId, saved)) ? "done" : "gone";
  });

// Marks articles as read or saved, or not; undefined leaves that as it is.
// Articles that the user has no room to save are left out.
export const setStates = (
  userId: string,
  itemIds: number[],
  { read, saved }: { read?: boolean; saved?: boolean }
) =>
  transaction(async (tx) => {
    // As in setSaved
    await tx.feeds.lockForItems(itemIds);
    const tooLarge = new Set(saved ? await withoutRoom(tx, userId, itemIds) : []);
    if (read !== undefined) {
      await tx.itemStates.setMany(userId, itemIds, "read", read);
    }
    if (saved !== undefined) {
      const small = itemIds.filter((id) => !tooLarge.has(id));
      await tx.itemStates.setMany(userId, small, "saved", saved);
    }
  });

// Those that arrived until then, in microseconds, or all if it is 0.
export const markFeedRead = (
  userId: string,
  channelId: number,
  until: number,
  mutedIds: number[]
) => db.itemStates.markFeedRead(userId, channelId, until, mutedIds);

// Pass what getNewest returned with the list the user saw: ids only grow within
// a feed, so articles that arrived since stay unread, whatever their date.
// Hidden articles stay unread too, unless the list showed them.
export const markAllRead = (
  userId: string,
  newest: [number, number][],
  showHidden: boolean,
  mutedIds: number[]
) => db.itemStates.markAllRead(userId, newest, showHidden, mutedIds);
