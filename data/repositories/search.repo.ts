import { limiter, transaction } from "@/lib/db";
import { matchPattern, type Query } from "@/lib/feeds/searchQuery";
import { searchText } from "@/lib/feeds/searchText";

const limited = limiter({
  running: 2,
  wait: 3_000,
  busy: "still-searching",
  crowded: "too-many-searches",
  slow: "search-too-slow",
});

// The articles that contain every word of the query, newest first, or why there
// is no result.
export const searchItems = (userId: string, query: Query, limit: number) =>
  limited(userId, (tx) =>
    tx.search.find(userId, { ...query, pattern: matchPattern(query) }, limit)
  );

// Prepares one new or changed article for the search. Returns false if there is
// none left.
export const indexNextItem = () =>
  transaction(async (tx) => {
    const item = await tx.search.lockUnindexed();
    if (!item) return false;
    await tx.search.setText(item.id, searchText(item.html));
    return true;
  });
