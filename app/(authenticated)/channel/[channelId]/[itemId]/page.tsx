import { ChevronLeftIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import { notFound } from "next/navigation";
import { feedName, ItemDate, itemTitle } from "@/components/blocks/feed";
import { ItemContent } from "@/components/blocks/ItemContent";
import { getChannels } from "@/lib/database";
import { getItem } from "@/lib/items";
import { ReadState } from "@/components/blocks/ReadState";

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

  const item = await getItem(channel.id, Number(itemId));

  if (!item) {
    notFound();
  }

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
          {item.link && (
            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm underline underline-offset-4"
            >
              Open original
            </a>
          )}
        </header>
        <ReadState channelId={channel.id} itemId={item.id} read={item.read} />
        <ItemContent
          content={item.content}
          baseUrl={item.link || item.base_url}
        />
      </article>
    </div>
  );
}
