import type { getChannels } from "@/lib/database";
import type { ListItem } from "@/lib/items";
import type { List } from "@/lib/list";
import { feedName, ItemDate, itemTitle } from "./feed";

// Rendered on the server, where the time zone of the dates is the same for
// every page. Whether a row is read can change in the browser: ItemsList sets
// data-read on the element around it.
export const itemRows = (
  items: ListItem[],
  { channelId }: List,
  channels: Awaited<ReturnType<typeof getChannels>>
) => {
  // Within a single feed its name would repeat on every row.
  const names = new Map(
    channelId === null ? channels.map((c) => [c.id, feedName(c)]) : []
  );

  return items.map((item) => ({
    id: item.id,
    sort: item.sort,
    read: item.read,
    content: (
      <>
        <h3
          dir="auto"
          className="mb-1 text-sm leading-snug font-semibold group-data-read/item:font-normal group-data-read/item:text-foreground/70"
        >
          {itemTitle(item)}
        </h3>
        <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          {names.has(item.channel_id) && <bdi>{names.get(item.channel_id)}</bdi>}
          <ItemDate item={item} />
        </div>
        {item.excerpt && (
          <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
            {item.excerpt}
          </p>
        )}
      </>
    ),
  }));
};

export type ItemRow = ReturnType<typeof itemRows>[number];
