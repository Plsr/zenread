import { getSidebar } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { listSavedItems } from "@/data/repositories/items.repo";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import type { SavedArticle } from "@/lib/types";

const getArticles = async (userId: string): Promise<SavedArticle[]> =>
  (await listSavedItems(userId)).map((item) => ({
    id: item.id,
    feedName: feedName(item),
    title: articleTitle(item.title),
    excerpt: item.excerpt,
    date: displayDate(item.published_at),
  }));

// The articles come later, so that the page need not wait. Undefined if signed out.
export const getSavedLayout = async () => {
  const userId = await getUserId();
  if (!userId) return;

  return { sidebar: await getSidebar(userId), articles: getArticles(userId) };
};
