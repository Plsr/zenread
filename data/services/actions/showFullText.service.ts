import { format } from "date-fns";
import { toArticleBody } from "@/data/context/articleDetails";
import { getUserId } from "@/data/context/session";
import { HOUR } from "@/data/context/visitor";
import { findFullText, storeFullText } from "@/data/repositories/items.repo";
import { claim } from "@/data/repositories/limits.repo";
import { loadFullText } from "@/data/repositories/remoteArticles.repo";
import { LoadError } from "@/lib/feeds/LoadError";
import type { ArticleDetails, Result } from "@/lib/types";

// The text from the article's own page: the stored one if any reader has asked
// before, else extracted now. If that fails, the error is the reason, written
// for the user.
export const showFullText = async (
  itemId: number
): Promise<
  Result<
    { body: ArticleDetails["body"]; date: string }, // when it was extracted
    | "unauthenticated"
    | "article-not-found"
    | "too-many-articles"
    | "failed"
    | LoadError["message"]
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const toData = (html: string, baseUrl: string, fetchedAt: Date) => ({
    data: { body: toArticleBody(html, baseUrl), date: format(fetchedAt, "d MMM yyyy") },
  });

  try {
    const item = await findFullText(userId, itemId);
    if (!item?.link) return { error: "article-not-found" };
    if (item.full_html !== null) {
      return toData(item.full_html, item.full_base_url, item.full_fetched_at);
    }

    if (!(await claim(`full:${userId}`, 60, HOUR))) {
      return { error: "too-many-articles" };
    }
    const { html, url } = await loadFullText(item.link, item.content ?? "");
    // Without room, the reader still gets the text, but it is not kept.
    await storeFullText(itemId, html, url);
    return toData(html, url, new Date());
  } catch (error) {
    if (error instanceof LoadError) return { error: error.message };
    console.error("Failed to load the full article", error);
    return { error: "failed" };
  }
};
