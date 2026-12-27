import { getSidebar } from "@/data/context/channels";
import { getUser } from "@/data/context/session";
import { listSavedItems } from "@/data/repositories/items.repo";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import type { Result, SavedArticle, Sidebar } from "@/lib/types";

const getArticles = async (userId: string): Promise<SavedArticle[]> =>
  (await listSavedItems(userId)).map((item) => ({
    id: item.id,
    feedName: feedName(item),
    title: articleTitle(item.title),
    excerpt: item.excerpt,
    date: displayDate(item.published_at),
  }));

// The articles come later, so that the page need not wait.
export const getSavedLayout = async (): Promise<
  Result<
    { sidebar: Sidebar; articles: Promise<SavedArticle[]> },
    "unauthenticated"
  >
> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };

  return {
    data: { sidebar: await getSidebar(user), articles: getArticles(user.id) },
  };
};
