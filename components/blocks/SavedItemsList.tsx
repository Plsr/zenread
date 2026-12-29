import { useMemo } from "react";
import type { SavedArticle } from "@/lib/types";
import { ArticleDate } from "./feed";
import { ItemLink } from "./ItemLink";
import { useKeepList } from "./KeptLists";
import type { ListStatus } from "./ListPane";
import { ListRows } from "./ListRows";
import { Message } from "./RssItemsList";

// No unread marks or numbers here: this is not a to-do list.
export const SavedItemsList = ({
  articles,
  status,
}: {
  articles: SavedArticle[];
  status: ListStatus;
}) => {
  const content = useMemo(() => ({ saved: articles }), [articles]);
  useKeepList("saved", status === "fresh" ? content : null);

  return (
    <>
      <h2 className="border-b pr-4 pl-7 py-3 font-serif text-lg font-semibold">Saved</h2>
      {articles.length === 0 && (
        <Message>
          Nothing saved yet. Use “Save” on an article to keep it here.
        </Message>
      )}
      <ListRows listId="saved" status={status}>
        {articles.map((article) => (
          <li key={article.id}>
            <ItemLink list="saved" itemId={article.id}>
              <h3 dir="auto" className="mb-1 font-serif font-medium leading-snug">
                {article.title}
              </h3>
              <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                <bdi>{article.feedName}</bdi>
                <ArticleDate date={article.date} />
              </div>
              {article.excerpt && (
                <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                  {article.excerpt}
                </p>
              )}
            </ItemLink>
          </li>
        ))}
      </ListRows>
    </>
  );
};
