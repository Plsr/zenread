import { format } from "date-fns";
import { XMLParser } from "fast-xml-parser";
import { decode } from "he";
import { cache } from "react";

// TODO: Adapt so its consistent with the RSS 2.0 Specs
// https://www.rssboard.org/rss-specification#hrelementsOfLtitemgt
export type FeedItem = {
  title?: string;
  link?: string;
  description?: string;
  summary?: string;
  content?: string;
  "content:encoded"?: string;
  pubDate?: string;
  published?: string;
  updated?: string;
};

// null means the feed could not be loaded or is not a feed.
export const getFeedItems = cache(
  async (url: string): Promise<FeedItem[] | null> => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;

      const data = new XMLParser({}).parse(await res.text());
      if (data.rss === undefined && data.feed === undefined) return null;

      // The parser returns an object, not an array, for a single item.
      return [data.rss?.channel?.item ?? data.feed?.entry ?? []].flat();
    } catch (error) {
      console.error("Failed to load feed", url, error);
      return null;
    }
  }
);

export const feedName = (channel: { name: string | null; url: string }) =>
  channel.name || new URL(channel.url).hostname;

// The parser returns an object for a field with child markup; skip those.
export const feedText = (...values: unknown[]) =>
  String(
    values.find((v) => typeof v === "string" || typeof v === "number") ?? ""
  );

export const itemTitle = (item: FeedItem) =>
  decode(feedText(item.title) || "Untitled");

export const ItemDate = ({ item }: { item: FeedItem }) => {
  const date = new Date(item.pubDate ?? item.published ?? item.updated ?? "");

  if (isNaN(date.getTime())) return null;

  return (
    <time
      dateTime={date.toISOString()}
      className="block text-xs tabular-nums text-muted-foreground"
    >
      {format(date, "d MMM yyyy")}
    </time>
  );
};
