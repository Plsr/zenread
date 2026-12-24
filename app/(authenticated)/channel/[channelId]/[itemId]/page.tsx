import { ChevronLeftIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  feedName,
  feedText,
  getFeedItems,
  ItemDate,
  itemTitle,
} from "@/components/blocks/feed";
import { ItemContent } from "@/components/blocks/ItemContent";
import { getChannels } from "@/lib/database";

export default async function Page({
  params,
}: {
  params: Promise<{ channelId: string; itemId: string }>;
}) {
  const { channelId, itemId } = await params;
  const channels = await getChannels();
  const channel = channels.find(
    (channel) => channel.id === parseInt(channelId)
  );

  // The list pane already says "Feed not found".
  if (!channel) {
    return null;
  }

  const items = await getFeedItems(channel.url);
  const item = items?.[Number(itemId)];

  if (items && !item) {
    notFound();
  }

  const link = feedText(item?.link);

  return (
    <div key={itemId} data-article className="h-full overflow-y-auto overscroll-contain">
      <article className="mx-auto max-w-[calc(52ch+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(52ch+4rem)] lg:px-8 lg:py-10">
        <Link
          href={`/channel/${channel.id}`}
          className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:hidden"
        >
          <ChevronLeftIcon className="size-4 shrink-0" />
          <bdi>{feedName(channel)}</bdi>
        </Link>
        {item ? (
          <>
            <header className="mb-8">
              {/* Negative tracking pulls apart the joined letters of Arabic script. */}
              <h1
                dir="auto"
                className={`mb-2 text-2xl font-bold leading-tight lg:text-3xl ${
                  /\p{Script=Arabic}/u.test(itemTitle(item)) ? "" : "tracking-tight"
                }`}
              >
                {itemTitle(item)}
              </h1>
              <ItemDate item={item} />
              {/^https?:\/\//i.test(link) && (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block text-sm underline underline-offset-4"
                >
                  Open original
                </a>
              )}
            </header>
            <ItemContent
              content={feedText(
                item["content:encoded"],
                item.content,
                item.description,
                item.summary
              )}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Could not load this feed. Try refreshing.
          </p>
        )}
      </article>
    </div>
  );
}
