import { ChevronLeftIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import type { FullItem } from "@/lib/items";
import { feedName, ItemDate, itemTitle } from "./feed";
import { ItemContent } from "./ItemContent";
import { ReadState } from "./ReadState";
import { SaveButton } from "./SaveButton";

type Props = {
  item: FullItem;
  list: number | "saved"; // where it was opened from, a channel id or "saved"
};

export const Article = ({ item, list }: Props) => {
  return (
    <div key={item.id} data-article className="h-full overflow-y-auto overscroll-contain">
      <article className="mx-auto max-w-[calc(52ch+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(52ch+4rem)] lg:px-8 lg:py-10">
        <Link
          href={`/channel/${list}`}
          className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:hidden"
        >
          <ChevronLeftIcon className="size-4 shrink-0" />
          <bdi>{list === "saved" ? "Saved" : feedName(item)}</bdi>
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
          {list === "saved" && (
            <p className="mb-1 text-sm text-muted-foreground">
              <bdi>{feedName(item)}</bdi>
            </p>
          )}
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
        <div className="mb-8 flex flex-wrap items-start gap-2">
          <SaveButton
            itemId={item.id}
            saved={item.saved}
            followed={item.channel_id !== null}
          />
          <ReadState
            itemId={item.id}
            read={item.read}
            channelId={list === "saved" ? undefined : list}
          />
        </div>
        <ItemContent
          content={item.content}
          baseUrl={item.link || item.base_url}
        />
      </article>
    </div>
  );
};
