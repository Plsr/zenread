import { db, transaction } from "@/lib/db";

export const listItems = (userId: string, channelId: number) =>
  db.items.listForChannel(userId, channelId);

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

// Pass the highest id in the list the user saw: ids only grow within a feed, so
// articles that arrived since stay unread, whatever their date.
export const markAllRead = (userId: string, channelId: number, lastId: number) =>
  db.itemStates.markAllRead(userId, channelId, lastId);
