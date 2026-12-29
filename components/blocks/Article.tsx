import type { ArticleDetails } from "@/lib/types";
import { Button } from "../ui/button";
import { ArticleBar } from "./ArticleBar";
import { ArticleDate } from "./feed";
import { ItemContent } from "./ItemContent";
import { MarkRead } from "./MarkRead";
import { TeaserNote } from "./TeaserNote";

type Props = {
  article: ArticleDetails;
  listName: string;
};

export const Article = ({ article, listName }: Props) => {
  return (
    <div key={article.id} data-article className="flex h-full flex-col">
      <MarkRead itemId={article.id} read={article.read} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <article className="mx-auto max-w-[calc(36rem+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(36rem+4rem)] lg:px-8 lg:py-10">
          <header className={article.link ? "mb-5" : "mb-8"}>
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
          {article.link && (
            <Button variant="outline" size="sm" className="mb-8" asChild>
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
          <ItemContent body={article.body} />
          {article.teaser && <TeaserNote teaser={article.teaser} link={article.link} />}
        </article>
      </div>
      <ArticleBar listName={listName} article={{ id: article.id, saved: article.saved }} />
    </div>
  );
};
