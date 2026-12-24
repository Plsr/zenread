import { ChevronLeftIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import type { FullItem } from "@/lib/items";
import { withoutHidden } from "@/lib/list";
import { feedName, ItemDate, itemTitle } from "./feed";
import { FullText } from "./FullText";
import { ItemContent } from "./ItemContent";
import { ReadState } from "./ReadState";
import { SaveButton } from "./SaveButton";

type Props = {
  item: FullItem;
  list: string; // where it was opened from: "saved", or see lib/list.ts
  listName: string;
};

export const Article = ({ item, list, listName }: Props) => {
  return (
    <div key={item.id} data-article className="h-full overflow-y-auto overscroll-contain">
      <article className="mx-auto max-w-[calc(52ch+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(52ch+4rem)] lg:px-8 lg:py-10">
        <Link
          href={`/channel/${list}`}
          className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:hidden"
        >
          <ChevronLeftIcon className="size-4 shrink-0" />
          <bdi>{listName}</bdi>
        </Link>
        <header className={item.link ? "mb-2" : "mb-8"}>
          {/* Negative tracking pulls apart the joined letters of Arabic script. */}
          <h1
            dir="auto"
            className={`mb-2 text-2xl font-bold leading-tight lg:text-3xl ${
              /\p{Script=Arabic}/u.test(itemTitle(item)) ? "" : "tracking-tight"
            }`}
          >
            {itemTitle(item)}
          </h1>
          <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
            {withoutHidden(list) !== String(item.channel_id) && <bdi>{feedName(item)}</bdi>}
            <ItemDate item={item} />
          </div>
          {item.link && (
            <a
              id="open-original"
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm underline underline-offset-4"
            >
              Open original
            </a>
          )}
        </header>
        <FullText
          itemId={item.id}
          link={item.link}
          actions={
            <>
              <SaveButton itemId={item.id} saved={item.saved} />
              <ReadState
                itemId={item.id}
                read={item.read}
                list={list === "saved" ? undefined : list}
              />
            </>
          }
        >
          <ItemContent
            content={item.content}
            baseUrl={item.link || item.base_url}
          />
        </FullText>
      </article>
    </div>
  );
};
