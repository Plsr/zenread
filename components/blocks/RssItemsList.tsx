import { getChannels } from "@/lib/database";
import { getItems } from "@/lib/items";
import { feedName, ItemDate, itemTitle } from "./feed";
import { ItemLink } from "./ItemLink";

type Props = {
  channelId: number;
};

const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);

export const RssItemsList = async ({ channelId }: Props) => {
  const channels = await getChannels();
  const channel = channels.find((channel) => channel.id === channelId);

  if (!channel) {
    return <Message>Feed not found.</Message>;
  }

  const items = await getItems(channelId);

  return (
    <>
      <h2
        title={feedName(channel)}
        className="truncate border-b px-4 py-3 text-sm font-semibold"
      >
        <bdi>{feedName(channel)}</bdi>
      </h2>
      {items.length === 0 && (
        <Message>
          {channel.error
            ? `Could not load this feed: ${channel.error}.`
            : channel.fetched
              ? "This feed has no articles yet."
              : "This feed is being loaded. Try refreshing in a moment."}
        </Message>
      )}
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
        {items.map((item) => (
          <li key={item.id}>
            <ItemLink channelId={channelId} itemId={item.id}>
              <h3 dir="auto" className="mb-1 text-sm font-medium leading-snug">
                {itemTitle(item)}
              </h3>
              <ItemDate item={item} />
              {item.excerpt && (
                <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                  {item.excerpt}
                </p>
              )}
            </ItemLink>
          </li>
        ))}
      </ul>
    </>
  );
};
