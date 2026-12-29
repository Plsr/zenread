"use client";

import { useParams } from "next/navigation";
import { useKeptList } from "@/components/blocks/KeptLists";
import { ListArticles, LoadingList } from "@/components/blocks/ListPane";
import { ListSheet, NoArticle } from "@/components/blocks/ListSheet";

// Links fetch this in advance, so it shows at once: a list opened before with
// its articles, until the server has sent the list again.
export default function Loading() {
  const { listId, itemId } = useParams<{ listId: string; itemId?: string }>();
  const kept = useKeptList(listId);

  return (
    <ListSheet
      list={
        kept ? <ListArticles listId={listId} content={kept} status="loading" /> : <LoadingList />
      }
    >
      {itemId ? (
        <div data-article role="status" className="p-6 text-sm text-muted-foreground">
          Loading article…
        </div>
      ) : (
        <NoArticle />
      )}
    </ListSheet>
  );
}
