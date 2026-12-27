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

// Sanitized, so unsafe HTML never leaves the data layer. Null if it is too long.
export const toArticleBody = (html: string, baseUrl: string): ArticleDetails["body"] => {
  const safe = sanitizeArticle(html, baseUrl);
  return safe === null ? null : { html: safe, direction: textDirection(safe) };
};

export const toArticleDetails = (item: Item): ArticleDetails => ({
  id: item.id,
  feedName: feedName(item),
  title: articleTitle(item.title),
  date: displayDate(item.published_at),
  link: item.link,
  body:
    item.content === null
      ? null
      : toArticleBody(item.content, item.link || item.base_url),
  read: item.read,
  saved: item.saved,
});
