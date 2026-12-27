import { toArticleDetails } from "@/data/context/articleDetails";
import { getUserId } from "@/data/context/session";
import { findItem } from "@/data/repositories/items.repo";
import type { ArticleDetails, Result } from "@/lib/types";

export const getSavedArticlePage = async (
  itemId: number
): Promise<Result<ArticleDetails, "unauthenticated" | "article-not-found">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const item = await findItem(userId, itemId);
  return item ? { data: toArticleDetails(item) } : { error: "article-not-found" };
};
