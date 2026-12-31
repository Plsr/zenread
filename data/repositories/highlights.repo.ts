import { type Db, db, transaction } from "@/lib/db";
import { feedName } from "@/lib/feeds/display";
import { withoutRoom } from "./items.repo";

// All highlights and notes of a user, which one page shows at once
const MAX_BYTES = 2_000_000;

export const listHighlights = (userId: string) => db.highlights.list(userId);

export const listItemHighlights = (userId: string, itemId: number) =>
  db.highlights.listForItem(userId, itemId);

// Checked after the change, which is then undone.
class TooMuch extends Error {}

const checkRoom = async (tx: Db, userId: string) => {
  if ((await tx.highlights.size(userId)) > MAX_BYTES || (await tx.storage.isFull())) {
    throw new TooMuch();
  }
};

const withRoom = async <T>(run: (tx: Db) => Promise<T>) => {
  try {
    return await transaction(run);
  } catch (error) {
    if (error instanceof TooMuch) return "full" as const;
    throw error;
  }
};

// Also saves the article, or a clean-up would delete it, unless the user has no
// room for that. `replaces` are highlights that this one covers.
export const addHighlight = (
  userId: string,
  itemId: number,
  highlight: { quote: string; position: number; note: string },
  replaces: number[]
) =>
  withRoom(async (tx) => {
    // As in setSaved
    await tx.feeds.lockForItems([itemId]);
    const hasRoom = (await withoutRoom(tx, userId, [itemId])).length === 0; // locks the user
    const item = await tx.items.find(userId, itemId);
    if (!item) return "gone" as const;

    await tx.highlights.remove(userId, replaces);
    const id = await tx.highlights.insert(userId, itemId, {
      ...highlight,
      title: item.title,
      link: item.link,
      feedName: feedName(item),
      date: item.published_at,
    });
    await checkRoom(tx, userId);
    if (hasRoom) await tx.itemStates.setSaved(userId, itemId, true);
    return { id, saved: hasRoom || item.saved, wasSaved: item.saved };
  });

export const setNote = (userId: string, id: number, note: string) =>
  withRoom(async (tx) => {
    await tx.users.lock(userId);
    if (!(await tx.highlights.setNote(userId, id, note))) return "gone" as const;
    await checkRoom(tx, userId);
    return "done" as const;
  });

export const removeHighlight = (userId: string, id: number) =>
  db.highlights.remove(userId, [id]);
