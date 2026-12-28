import {
  articleTitle,
  displayDate,
  feedName,
  textDirection,
} from "@/lib/feeds/display";
import { sanitizeArticle } from "@/lib/feeds/sanitize";
import { findItem } from "@/data/repositories/items.repo";
import type { ArticleDetails } from "@/lib/types";

type Item = NonNullable<Awaited<ReturnType<typeof findItem>>>;

// Sanitizes the content, so the feed's own HTML never leaves the data layer.
export const toArticleDetails = (item: Item): ArticleDetails => {
  const html =
    item.content === null
      ? null
      : sanitizeArticle(item.content, item.link || item.base_url);

  return {
    id: item.id,
    feedName: feedName(item),
    title: articleTitle(item.title),
    date: displayDate(item.published_at),
    link: item.link,
    body: html === null ? null : { html, direction: textDirection(html) },
    read: item.read,
    saved: item.saved,
  };
};
