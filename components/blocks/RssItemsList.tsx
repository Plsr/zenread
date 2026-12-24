import { getChannels } from "@/lib/database";
import { htmlToText } from "@/lib/sanitize";
import { feedName, getFeed, ItemDate, itemTitle } from "./feed";
import { ItemLink } from "./ItemLink";

type Props = {
  channelId: number;
};

// Two lines are shown, so there is no need to parse the whole article.
const excerpt = (html: string) => htmlToText(html.slice(0, 5000)).slice(0, 300);

const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);

export const RssItemsList = async ({ channelId }: Props) => {
  const channels = await getChannels();
  const channel = channels.find((channel) => channel.id === channelId);

  if (!channel) {
    return <Message>Feed not found.</Message>;
  }

  const items = (await getFeed(channel.url))?.items;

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
          const text = excerpt(item.summary);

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
