import { getChannels } from "@/lib/database";
import { getItems } from "@/lib/items";
import { feedName, ItemDate, itemTitle } from "./feed";
import { ItemLink } from "./ItemLink";
import { MarkAllRead } from "./MarkAllRead";

type Props = {
  channelId: number;
};

export const Message = ({ children }: { children: React.ReactNode }) => (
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
      <div className="flex items-center gap-2 border-b py-1 pr-1 pl-4">
        <h2
          title={feedName(channel)}
          className="min-w-0 flex-1 truncate py-2 text-sm font-semibold"
        >
          <bdi>{feedName(channel)}</bdi>
        </h2>
        {items.length > 0 && (
          <MarkAllRead
            channelId={channelId}
            lastId={items.reduce((last, { id }) => Math.max(last, id), 0)}
            hasUnread={items.some((item) => !item.read)}
          />
        )}
      </div>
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
            <ItemLink list={channelId} itemId={item.id}>
              {!item.read && (
                <>
                  <span
                    aria-hidden
                    className="absolute top-[1.125rem] left-1.5 size-1.5 rounded-full bg-foreground"
                  />
                  <span className="sr-only">Unread</span>
                </>
              )}
              <h3
                dir="auto"
                className={`mb-1 text-sm leading-snug ${
                  item.read ? "text-foreground/70" : "font-semibold"
                }`}
              >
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
