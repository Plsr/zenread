import { getSidebar } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { listSavedItems } from "@/data/repositories/items.repo";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import type { Result, SavedArticle, SidebarChannel } from "@/lib/types";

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
    { sidebar: SidebarChannel[]; articles: Promise<SavedArticle[]> },
    "unauthenticated"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  return {
    data: { sidebar: await getSidebar(userId), articles: getArticles(userId) },
  };
};
