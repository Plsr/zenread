"use client";

import { startTransition, Suspense, use, useEffect, useState } from "react";
import type { ListContent } from "@/lib/keptLists";
import type { ListDetails, MutedError, Result, SavedArticle } from "@/lib/types";
import { mutedErrors } from "@/lib/util/mutedErrors";
import { useKeptList } from "./KeptLists";
import { Message, RssItemsList } from "./RssItemsList";
import { SavedItemsList } from "./SavedItemsList";

// Where the content comes from: "kept" since the last visit while the server
// sends it again, the same before the page itself is there, or the server.
export type ListStatus = "loading" | "kept" | "fresh";

type Loading =
  | { list: Promise<Result<ListDetails, "list-not-found" | MutedError>> }
  | { saved: Promise<SavedArticle[]> };

export const LoadingList = () => (
  <p data-entry role="status" className="py-4 pr-4 pl-7 text-sm text-muted-foreground">
    Loading articles…
  </p>
);

export const ListArticles = ({
  listId,
  content,
  status,
}: {
  listId: string;
  content: ListContent;
  status: ListStatus;
}) =>
  "saved" in content ? (
    <SavedItemsList articles={content.saved} status={status} />
  ) : (
    <RssItemsList listId={listId} details={content.details} status={status} />
  );

const Content = ({ listId, data }: { listId: string; data: Loading }) => {
  const kept = useKeptList(listId);
  const [status, setStatus] = useState<ListStatus>(kept ? "kept" : "fresh");
  const promise: Promise<unknown> = "saved" in data ? data.saved : data.list;

  useEffect(() => {
    if (status === "fresh") return;
    let current = true;
    const finish = () => {
      if (current) startTransition(() => setStatus("fresh"));
    };
    promise.then(finish, finish); // use() below throws the error
    return () => {
      current = false;
    };
  }, [promise, status]);

  // One place for both, so that the list on screen is updated, not replaced.
  let content = kept;
  if (!kept || status === "fresh") {
    if ("saved" in data) {
      content = { saved: use(data.saved) };
    } else {
      const { data: details, error } = use(data.list);
      if (error) {
        return (
          <Message>
            {error === "list-not-found"
              ? `${listId.startsWith("folder-") ? "Folder" : "Feed"} not found.`
              : mutedErrors[error]}
          </Message>
        );
      }
      content = { details };
    }
  }
  return content && <ListArticles listId={listId} content={content} status={status} />;
};

export const ListPane = ({ listId, data }: { listId: string; data: Loading }) => (
  <Suspense key={listId} fallback={<LoadingList />}>
    <Content listId={listId} data={data} />
  </Suspense>
);
