import type { ArticleDetails, Highlight } from "@/lib/types";
import { cn } from "@/lib/utils";
import { buttonClass } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { MarkRead } from "./ArticleActions";
import { ArticleBar } from "./ArticleBar";
import { ArticleMeta } from "./ArticleMeta";
import { ArticleText } from "./ArticleText";

type Props = { article: ArticleDetails; highlights: Highlight[]; listName: string };

export const Article = ({ article, highlights, listName }: Props) => {
  const { id, title, link, feedName, date, read, saved } = article;

  return (
    <div key={id} data-article className="flex h-full flex-col">
      <MarkRead itemId={id} read={read} />
      <ScrollArea data-scroll>
        <article className="mx-auto max-w-[calc(36rem+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(36rem+4rem)] lg:px-8 lg:py-10">
          <header className={link ? "mb-5" : "mb-8"}>
            <h1
              dir="auto"
              className={cn(
                "mb-3 font-serif text-[1.75rem] font-semibold leading-tight lg:text-4xl",
                // It pulls apart the joined letters of Arabic script.
                !/\p{Script=Arabic}/u.test(title) && "tracking-tight"
              )}
            >
              {title}
            </h1>
            <ArticleMeta feedName={feedName} date={date} />
          </header>
          {link && (
            <a
              id="open-original"
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass({ variant: "outline", size: "sm", className: "mb-8" })}
            >
              Open original
            </a>
          )}
          <ArticleText article={article} highlights={highlights} />
        </article>
      </ScrollArea>
      <ArticleBar listName={listName} article={{ id, saved }} />
    </div>
  );
};
