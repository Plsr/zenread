import { getArticle } from "@/data/context/articles";
import { getChannels } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";

// Undefined if the user does not follow the feed or is signed out. Without an
// article if the feed does not have it.
export const getArticlePage = async (channelId: number, itemId: number) => {
  const userId = await getUserId();
  if (!userId) return;
  if (!(await getChannels(userId)).some(({ id }) => id === channelId)) return;

  const found = await getArticle(userId, itemId);
  return { article: found?.channelId === channelId ? found.article : undefined };
};
