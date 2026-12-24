import { decode } from "he";
import { getChannels } from "@/lib/database";
import {
  type FeedItem,
  feedName,
  feedText,
  getFeedItems,
  ItemDate,
  itemTitle,
} from "./feed";
import { ItemLink } from "./ItemLink";

type Props = {
  channelId: number;
};

const excerpt = (html: string) =>
  decode(
    html
      .replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, "")
  )
    .trim()
    .slice(0, 300);

const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);

export const RssItemsList = async ({ channelId }: Props) => {
  const channels = await getChannels();
  const channel = channels.find((channel) => channel.id === channelId);

  if (!channel) {
    return <Message>Feed not found.</Message>;
  }

  const items = await getFeedItems(channel.url);

  return (
    <>
      <h2
        title={feedName(channel)}
        className="truncate border-b px-4 py-3 text-sm font-semibold"
      >
        <bdi>{feedName(channel)}</bdi>
      </h2>
      {!items && <Message>Could not load this feed. Try refreshing.</Message>}
      {items?.length === 0 && <Message>This feed has no articles yet.</Message>}
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
        {items?.map((item, index) => {
          const text = excerpt(feedText(item.description, item.summary));

          return (
            <li key={index}>
              <ItemLink channelId={channelId} index={index}>
                <h3 dir="auto" className="mb-1 text-sm font-medium leading-snug">
                  {itemTitle(item)}
                </h3>
                <ItemDate item={item} />
                {text && (
                  <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                    {text}
                  </p>
                )}
              </ItemLink>
            </li>
          );
        })}
      </ul>
    </>
  );
};

// Still imported by the unused lib/network.ts.
export type RSSItem = FeedItem;
