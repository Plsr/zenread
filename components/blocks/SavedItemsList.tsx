import { useMemo } from "react";
import type { SavedArticle } from "@/lib/types";
import { useKeepList } from "./KeptLists";
import type { ListStatus } from "./ListPane";
import { Message } from "./RssItemsList";
import { SavedRows } from "./SavedRows";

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
      <SavedRows articles={articles} status={status} />
    </>
  );
};
