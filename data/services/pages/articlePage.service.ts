import { toArticleDetails } from "@/data/context/articleDetails";
import { getChannels } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { findItem } from "@/data/repositories/items.repo";
import type { ArticleDetails, Result } from "@/lib/types";

export const getArticlePage = async (
  channelId: number,
  itemId: number
): Promise<
  Result<ArticleDetails, "unauthenticated" | "channel-not-found" | "article-not-found">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  if (!(await getChannels(userId)).some(({ id }) => id === channelId)) {
    return { error: "channel-not-found" };
  }

  const item = await findItem(userId, itemId);
  return item?.channel_id === channelId
    ? { data: toArticleDetails(item) }
    : { error: "article-not-found" };
};
