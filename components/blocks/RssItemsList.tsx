import type { ChannelDetails } from "@/lib/types";
import { ArticleDate } from "./feed";
import { ItemLink } from "./ItemLink";
import { MarkAllRead } from "./MarkAllRead";
import { RetryFeed } from "./RetryFeed";

type Props = {
  channel?: ChannelDetails; // undefined if the user does not follow it
};

export const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);

export const RssItemsList = async ({ channel }: Props) => {
  if (!channel) {
    return <Message>Feed not found.</Message>;
  }

  const { articles, lastId, hasUnread, emptyMessage } = await channel.list;

  return (
    <>
      <div className="flex items-center gap-2 border-b py-1 pr-1 pl-4">
        <h2
          // RetryFeed moves focus here once the feed works again.
          id="feed-title"
          tabIndex={-1}
          title={channel.name}
          className="min-w-0 flex-1 truncate py-2 text-sm font-semibold"
        >
          <bdi>{channel.name}</bdi>
        </h2>
        {articles.length > 0 && (
          <MarkAllRead
            channelId={channel.id}
            lastId={lastId}
            hasUnread={hasUnread}
          />
        )}
      </div>
      {channel.problem && (
        <div className="border-b bg-muted px-4 py-3 text-sm wrap-anywhere">
          <p className="font-medium">This feed is not updating</p>
          <p className="mb-2 text-muted-foreground">
            {channel.problem.reason}.{" "}
            {channel.problem.lastWorked
              ? `It last worked ${channel.problem.lastWorked}.`
              : "It has never worked."}
          </p>
          <RetryFeed channelId={channel.id} />
        </div>
      )}
      {channel.leftOut && (
        <div className="border-b bg-muted px-4 py-3 text-sm">
          <p className="font-medium">Some new articles are missing</p>
          <p className="text-muted-foreground">{channel.leftOut}.</p>
        </div>
      )}
      {emptyMessage && <Message>{emptyMessage}</Message>}
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
        {articles.map((article) => (
          <li key={article.id}>
            <ItemLink list={channel.id} itemId={article.id}>
              {!article.read && (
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
                  article.read ? "text-foreground/70" : "font-semibold"
                }`}
              >
                {article.title}
              </h3>
              <ArticleDate date={article.date} />
              {article.excerpt && (
                <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                  {article.excerpt}
                </p>
              )}
            </ItemLink>
          </li>
        ))}
      </ul>
    </>
  );
};
