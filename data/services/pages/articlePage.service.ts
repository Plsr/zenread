import { toArticleDetails } from "@/data/context/articleDetails";
import { getChannels } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { findItem } from "@/data/repositories/items.repo";

// Undefined if the user does not follow the feed or is signed out. Without an
// article if the feed does not have it.
export const getArticlePage = async (channelId: number, itemId: number) => {
  const userId = await getUserId();
  if (!userId) return;
  if (!(await getChannels(userId)).some(({ id }) => id === channelId)) return;

  const item = await findItem(userId, itemId);
  return { article: item?.channel_id === channelId ? toArticleDetails(item) : undefined };
};
