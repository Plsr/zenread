import { sanitizeArticle } from "@/data/feeds/sanitize";
import { findItem } from "@/data/repositories/items";
import type { Article } from "@/data/types";

// Sanitizes the content, so the feed's own HTML never leaves the data layer.
export const getArticle = async (userId: string, itemId: number) => {
  const item = await findItem(userId, itemId);
  if (!item) return;

  const { content, base_url, channel_id, ...rest } = item;
  const article: Article = {
    ...rest,
    html: content === null ? null : sanitizeArticle(content, item.link || base_url),
  };
  return { article, channelId: channel_id };
};
