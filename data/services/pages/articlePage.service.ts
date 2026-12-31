import { toArticleDetails } from "@/data/context/articleDetails";
import { getListName } from "@/data/context/lists";
import { getUserId } from "@/data/context/session";
import { listItemHighlights } from "@/data/repositories/highlights.repo";
import { findItem } from "@/data/repositories/items.repo";
import { withoutHidden } from "@/lib/list";
import type { ArticleDetails, Highlight, Result } from "@/lib/types";

export const getArticlePage = async (
  listId: string,
  itemId: number
): Promise<
  Result<
    { article: ArticleDetails; highlights: Highlight[]; listName: string },
    "unauthenticated" | "list-not-found" | "article-not-found"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const listName = await getListName(userId, listId);
  if (listName === undefined) return { error: "list-not-found" };

  const item = await findItem(userId, itemId);
  // Saved articles of feeds the user no longer follows are only in "Saved".
  if (!item || (listId !== "saved" && item.channel_id === null)) {
    return { error: "article-not-found" };
  }

  const article = toArticleDetails(item);
  if (withoutHidden(listId) === String(item.channel_id)) article.feedName = "";
  const highlights = await listItemHighlights(userId, itemId);
  return { data: { article, highlights, listName } };
};
