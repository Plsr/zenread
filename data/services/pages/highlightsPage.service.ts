import { getUserId } from "@/data/context/session";
import { listHighlights } from "@/data/repositories/highlights.repo";
import { articleTitle, displayDate } from "@/lib/feeds/display";
import type { HighlightedArticle, Result } from "@/lib/types";

// By article, the one highlighted last first. In an article, in the order of its
// text, after the notes on all of it.
export const getHighlightsPage = async (): Promise<
  Result<HighlightedArticle[], "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const articles = new Map<number, HighlightedArticle>();
  for (const row of await listHighlights(userId)) {
    const article = articles.get(row.item_id) ?? {
      id: row.item_id,
      listId: row.channel_id ? String(row.channel_id) : row.saved ? "saved" : null,
      title: articleTitle(row.title),
      feedName: row.feed_name,
      date: displayDate(row.published_at),
      link: row.link,
      highlights: [],
    };
    const { id, quote, position, note } = row;
    article.highlights.push({ id, quote, position, note });
    articles.set(row.item_id, article);
  }
  for (const { highlights } of articles.values()) {
    highlights.sort(
      (a, b) =>
        Number(a.quote !== "") - Number(b.quote !== "") ||
        a.position - b.position ||
        a.id - b.id
    );
  }
  return { data: [...articles.values()] };
};
