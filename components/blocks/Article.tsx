import { ChevronLeftIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import type { ArticleDetails } from "@/lib/types";
import { ArticleDate } from "./feed";
import { FullText } from "./FullText";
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
      <article className="mx-auto max-w-[calc(52ch+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(52ch+4rem)] lg:px-8 lg:py-10">
        <Link
          href={`/channel/${list}`}
          className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:hidden"
        >
          <ChevronLeftIcon className="size-4 shrink-0" />
          <bdi>{listName}</bdi>
        </Link>
        <header className={article.link ? "mb-2" : "mb-8"}>
          {/* Negative tracking pulls apart the joined letters of Arabic script. */}
          <h1
            dir="auto"
            className={`mb-2 text-2xl font-bold leading-tight lg:text-3xl ${
              /\p{Script=Arabic}/u.test(article.title) ? "" : "tracking-tight"
            }`}
          >
            {article.title}
          </h1>
          <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
            {article.feedName && <bdi>{article.feedName}</bdi>}
            <ArticleDate date={article.date} />
          </div>
          {article.link && (
            <a
              id="open-original"
              href={article.link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm underline underline-offset-4"
            >
              Open original
            </a>
          )}
        </header>
        <FullText
          itemId={article.id}
          link={article.link}
          actions={
            <>
              <SaveButton itemId={article.id} saved={article.saved} />
              <ReadState
                itemId={article.id}
                read={article.read}
                list={list === "saved" ? undefined : list}
              />
            </>
          }
        >
          <ItemContent body={article.body} />
          {article.teaser && <TeaserNote teaser={article.teaser} link={article.link} />}
        </FullText>
      </article>
    </div>
  );
};
