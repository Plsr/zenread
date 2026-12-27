import type { SavedArticle } from "@/lib/types";
import { ArticleDate } from "./feed";
import { ItemLink } from "./ItemLink";
import { Message } from "./RssItemsList";

// No unread marks or numbers here: this is not a to-do list.
export const SavedItemsList = async ({
  articles: loading,
}: {
  articles: Promise<SavedArticle[]>;
}) => {
  const articles = await loading;

  return (
    <>
      <h2 className="border-b px-4 py-3 text-sm font-semibold">Saved</h2>
      {articles.length === 0 && (
        <Message>
          Nothing saved yet. Use “Save” on an article to keep it here.
        </Message>
      )}
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
        {articles.map((article) => (
          <li key={article.id}>
            <ItemLink list="saved" itemId={article.id}>
              <p className="mb-1 truncate text-xs text-foreground/70">
                <bdi>{article.feedName}</bdi>
              </p>
              <h3 dir="auto" className="mb-1 text-sm font-medium leading-snug">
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
