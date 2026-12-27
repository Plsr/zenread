import { toArticleDetails } from "@/data/context/articleDetails";
import { getUserId } from "@/data/context/session";
import { findItem } from "@/data/repositories/items.repo";

// Undefined if there is no such article for this user.
export const getSavedArticlePage = async (itemId: number) => {
  const userId = await getUserId();
  const item = userId ? await findItem(userId, itemId) : undefined;
  return item && toArticleDetails(item);
};
