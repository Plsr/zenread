import { getUserId } from "@/data/context/session";
import { searchItems } from "@/data/repositories/search.repo";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import { makeExcerpt, parseQuery } from "@/lib/feeds/searchQuery";
import type { Result, SearchResult } from "@/lib/types";

const MAX_RESULTS = 50;

export const getSearchPage = async (
  text: string
): Promise<
  Result<
    // isFull: there may be more, which are older
    { results: SearchResult[]; isFull: boolean },
    "unauthenticated" | "still-searching" | "too-many-searches" | "search-too-slow"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const query = parseQuery(text);
  if (query.literal.length + query.other.length === 0) {
    return { data: { results: [], isFull: false } };
  }

  const found = await searchItems(userId, query, MAX_RESULTS);
  if (typeof found === "string") return { error: found };

  return {
    data: {
      results: found.map((item) => ({
        id: item.id,
        listId: String(item.channel_id ?? "saved"),
        title: articleTitle(item.title),
        feedName: feedName(item),
        date: displayDate(item.published_at),
        // The matches are enclosed in \u0001 and \u0002, so every second part is one.
        excerpt: makeExcerpt(item.part, item.start === 1, query)
          .split(/[\u0001\u0002]/)
          .map((text, i) => ({ text, isMatch: i % 2 === 1 }))
          .filter(({ text }) => text),
      })),
      isFull: found.length === MAX_RESULTS,
    },
  };
};
