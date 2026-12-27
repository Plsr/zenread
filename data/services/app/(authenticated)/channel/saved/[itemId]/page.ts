import { getArticle } from "@/data/context/articles";
import { getUserId } from "@/data/context/session";

// Undefined if there is no such article for this user.
export const getSavedArticlePage = async (itemId: number) => {
  const userId = await getUserId();
  return userId ? (await getArticle(userId, itemId))?.article : undefined;
};
