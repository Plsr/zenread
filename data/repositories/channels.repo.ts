import { db, isAccountFull, isInvalidData, transaction } from "@/lib/db";
import type { Feed } from "@/lib/feeds/feed";
import { storeFeed } from "./feeds.repo";

export const listChannels = (userId: string) => db.channels.list(userId);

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

// Subscribes without loading the feed. "full" means that the account has its
// maximum of feeds, "invalid" that the database cannot store this one.
export const importChannel = async (
  userId: string,
  url: string,
  name: string
): Promise<"added" | "exists" | "full" | "invalid"> => {
  try {
    return (await db.channels.insertNew(userId, url, name)) ? "added" : "exists";
  } catch (error) {
    if (isAccountFull(error)) return "full";
    if (isInvalidData(error)) return "invalid";
    throw error;
  }
};
