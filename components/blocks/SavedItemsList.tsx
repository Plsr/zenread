import type { SavedArticle } from "@/lib/types";
import { Message } from "./RssItemsList";
import { SavedRows } from "./SavedRows";

// No unread marks or numbers here: this is not a to-do list.
export const SavedItemsList = async ({
  articles: loading,
}: {
  articles: Promise<SavedArticle[]>;
}) => {
  const articles = await loading;

  return (
    <>
      <h2 className="border-b pr-4 pl-7 py-3 font-serif text-lg font-semibold">Saved</h2>
      {articles.length === 0 && (
        <Message>
          Nothing saved yet. Use “Save” on an article to keep it here.
        </Message>
      )}
      <SavedRows articles={articles} />
    </>
  );
};
