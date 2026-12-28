import { ChevronLeftIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import type { ArticleDetails } from "@/lib/types";
import { Button } from "../ui/button";
import { ArticleDate } from "./feed";
import { ItemContent } from "./ItemContent";
import { ReadState } from "./ReadState";
import { SaveButton } from "./SaveButton";
import { TeaserNote } from "./TeaserNote";

type Props = {
  article: ArticleDetails;
  list: string; // where it was opened from: "saved", or see lib/list.ts
  listName: string;
};

export const Article = ({ article, list, listName }: Props) => {
  return (
    <div key={article.id} data-article className="h-full overflow-y-auto overscroll-contain">
      <article className="mx-auto max-w-[calc(36rem+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(36rem+4rem)] lg:px-8 lg:py-10">
        <Link
          href={`/channel/${list}`}
          className="-mt-3 mb-1 -ml-1 flex w-fit max-w-full items-center gap-1 py-3 pr-3 text-sm text-muted-foreground hover:text-foreground lg:hidden"
        >
          <ChevronLeftIcon className="size-4 shrink-0" />
          <bdi>{listName}</bdi>
        </Link>
        <header className="mb-5">
          {/* Negative tracking pulls apart the joined letters of Arabic script. */}
          <h1
            dir="auto"
            className={`mb-3 font-serif text-[1.75rem] font-semibold leading-tight lg:text-4xl ${
              /\p{Script=Arabic}/u.test(article.title) ? "" : "tracking-tight"
            }`}
          >
            {article.title}
          </h1>
          <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
            {article.feedName && <bdi>{article.feedName}</bdi>}
            <ArticleDate date={article.date} />
          </div>
        </header>
        <div className="mb-8 flex flex-wrap items-start gap-2">
          <SaveButton itemId={article.id} saved={article.saved} />
          <ReadState
            itemId={article.id}
            read={article.read}
            list={list === "saved" ? undefined : list}
          />
          {article.link && (
            <Button variant="outline" size="sm" asChild>
              <a
                id="open-original"
                href={article.link}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open original
              </a>
            </Button>
          )}
        </div>
        <ItemContent body={article.body} />
        {article.teaser && <TeaserNote teaser={article.teaser} link={article.link} />}
      </article>
    </div>
  );
};
