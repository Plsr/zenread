import { format } from "date-fns";
import { cache } from "react";
import { type Feed, type Item, loadFeed } from "@/lib/feed";

// null means the feed could not be loaded or is not a feed.
export const getFeed = cache(async (url: string): Promise<Feed | null> => {
  try {
    return await loadFeed(url);
  } catch (error) {
    console.error("Failed to load feed", url, error);
    return null;
  }
});

export const feedName = (channel: { name: string | null; url: string }) =>
  channel.name || new URL(channel.url).hostname;

export const itemTitle = (item: Item) => item.title || "Untitled";

export const ItemDate = ({ item: { date } }: { item: Item }) =>
  date && (
    <time
      dateTime={date.toISOString()}
      className="block text-xs tabular-nums text-muted-foreground"
    >
      {format(date, "d MMM yyyy")}
    </time>
  );
