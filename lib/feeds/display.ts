import { format } from "date-fns";
import { decode } from "he";
import type { DisplayDate } from "../types.ts";

export const feedName = (feed: { name: string | null; url: string }) =>
  feed.name || new URL(feed.url).hostname;

export const articleTitle = (title: string) => title || "Untitled";

export const displayDate = (date: Date | null): DisplayDate | null =>
  date && { iso: date.toISOString(), label: format(date, "d MMM yyyy") };

// By majority, not dir="auto": that goes by the first letter, so a Latin byline
// would flip a whole Hebrew or Arabic article. The beginning is enough, and
// counting all letters of a very long article would block the server.
export const textDirection = (html: string) => {
  const text = decode(
    html.slice(0, 50_000).replace(/<(pre|code)\b[\s\S]*?<\/\1>|<[^>]*>/gi, "")
  );
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const rtl =
    text.match(
      /(?=\p{L})[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/gu
    )?.length ?? 0;

  return rtl > letters / 2 ? "rtl" : "ltr";
};
