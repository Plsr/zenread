import { format } from "date-fns";
import type { ListItem } from "@/data/types";

export const feedName = (channel: { name: string | null; url: string }) =>
  channel.name || new URL(channel.url).hostname;

export const itemTitle = (item: Pick<ListItem, "title">) =>
  item.title || "Untitled";

export const ItemDate = ({
  item: { published_at: date },
}: {
  item: Pick<ListItem, "published_at">;
}) =>
  date && (
    <time
      dateTime={date.toISOString()}
      className="block text-xs tabular-nums text-muted-foreground"
    >
      {format(date, "d MMM yyyy")}
    </time>
  );
