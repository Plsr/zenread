import { setTimeout } from "node:timers/promises";
import { db, isTimeout, transaction } from "@/lib/db";
import { matchPattern, type Query } from "@/lib/feeds/searchQuery";
import { searchText } from "@/lib/feeds/searchText";

// A search can take seconds, and every page needs a database connection. So
// searches get few of them, one per user, and not for long.
// ponytail: counted per process; use database locks with several app servers.
const MAX_RUNNING = 2; // of the 10 connections in the pool
const TIMEOUT = 3_000;
const running = new Set<string>();

// The articles that contain every word of the query, newest first, or why there
// is no result: "still-searching" is the user's own last search.
export const searchItems = async (userId: string, query: Query, limit: number) => {
  for (
    const end = Date.now() + TIMEOUT;
    running.has(userId) || running.size >= MAX_RUNNING;
    await setTimeout(50)
  ) {
    if (Date.now() > end) {
      return running.has(userId) ? "still-searching" : "too-many-searches";
    }
  }
  running.add(userId);
  try {
    return await transaction(async (tx) => {
      await tx.search.limitTime(TIMEOUT);
      return tx.search.find(userId, { ...query, pattern: matchPattern(query) }, limit);
    });
  } catch (error) {
    if (isTimeout(error)) return "search-too-slow";
    throw error;
  } finally {
    running.delete(userId);
  }
};

// Prepares one new or changed article for the search. Returns false if there is
// none left.
export const indexNextItem = () =>
  transaction(async (tx) => {
    const item = await tx.search.lockUnindexed();
    if (!item) return false;
    await tx.search.setText(item.id, searchText(item.html));
    return true;
  });
