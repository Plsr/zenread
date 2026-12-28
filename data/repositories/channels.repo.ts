import { db, isAccountFull, isInvalidData, transaction } from "@/lib/db";
import type { Feed } from "@/lib/feeds/feed";
import { storeFeed } from "./feeds.repo";

// Without unread counts if mutedIds, the articles with a muted word, is null.
export const listChannels = (userId: string, mutedIds: number[] | null) =>
  db.channels.list(userId, mutedIds);

// Their names and folders, for phone apps.
export const listNamedChannels = (userId: string) => db.channels.listNamed(userId);

// Returns the id of the subscription, which may already exist, or "full" if the
// account has its maximum of feeds. Pass the feed if it was just loaded, so that
// its articles show right away.
export const addChannel = async (
  userId: string,
  url: string,
  name: string,
  feed?: Feed
): Promise<number | "full"> => {
  try {
    return await transaction(async (tx) => {
      const { id, feed_id } = await tx.channels.insert(userId, url, name);
      if (feed) await storeFeed(tx, feed_id, feed);
      return id;
    });
  } catch (error) {
    if (isAccountFull(error)) return "full";
    throw error;
  }
};

export const renameChannel = (userId: string, id: number, name: string) =>
  db.channels.rename(userId, id, name);

export const removeChannel = (userId: string, id: number) =>
  db.channels.remove(userId, id);

// Takes the feed out of its folder if folderId is null. Returns false if the
// user has no such feed or folder.
export const moveChannel = (userId: string, id: number, folderId: number | null) =>
  db.channels.setFolder(userId, id, folderId);

// A folder that already has this name is used as it is. Returns false if the
// user has no such feed.
export const moveToNewFolder = (userId: string, id: number, name: string) =>
  db.channels.moveToNewFolder(userId, id, name);

export const setDisplay = (
  userId: string,
  id: number,
  inAll: boolean,
  hideAfterDays: number | null
) => db.channels.setDisplay(userId, id, inAll, hideAfterDays);

// Subscribes without loading the feed. "full" means that the account has its
// maximum of feeds, "invalid" that the database cannot store this one.
export const importChannel = async (
  userId: string,
  url: string,
  name: string,
  folder: string // empty for none
): Promise<"added" | "exists" | "full" | "invalid"> => {
  try {
    return (await db.channels.insertNew(userId, url, name, folder)) ? "added" : "exists";
  } catch (error) {
    if (isAccountFull(error)) return "full";
    if (isInvalidData(error)) return "invalid";
    throw error;
  }
};
