"use client";

import { type ReactNode, Suspense, use, useDeferredValue } from "react";
import type { ListView, SavedView } from "@/lib/types";
import { ArticleRows, type ListStatus, useNext } from "./ArticleRows";
import { FeedsList } from "./FeedsList";
import { useKeepList, useKeptList } from "./KeptLists";

const Message = ({ children }: { children: ReactNode }) => (
  <p className="py-4 pr-4 pl-7 text-sm text-muted-foreground">{children}</p>
);

export const LoadingList = () => (
  <div data-entry role="status">
    <Message>Loading articles…</Message>
  </div>
);

// No unread marks or numbers here: this is not a to-do list.
const SavedList = ({ view, status }: { view: SavedView; status: ListStatus }) => {
  const { articles } = view;
  useKeepList("saved", status === "fresh" ? view : null);

  return (
    <>
      <h2 className="border-b pr-4 pl-7 py-3 font-serif text-lg font-semibold">Saved</h2>
      {articles.length === 0 && (
        <Message>Nothing saved yet. Use “Save” on an article to keep it here.</Message>
      )}
      <ArticleRows
        listId="saved"
        status={status}
        rows={articles.map((article) => ({ ...article, saved: true }))}
        next={useNext(articles.map(({ id }) => id))}
      />
    </>
  );
};

type Props<View> = { listId: string; view: View; status: ListStatus };

export const List = ({ listId, view, status }: Props<ListView>) => {
  switch (view.kind) {
    case "feeds":
      return <FeedsList listId={listId} view={view} status={status} />;
    case "saved":
      return <SavedList view={view} status={status} />;
    case "error":
      return <Message>{view.message}</Message>;
  }
};

type PaneProps = { listId: string; view: Promise<ListView> };

// Shows a list kept since the last visit until the server has sent it again. Both
// in one place, so that the list on screen is updated, not replaced.
const Content = ({ listId, view }: PaneProps) => {
  const kept = useKeptList(listId);
  const loaded = useDeferredValue(view, kept && null);
  return kept && !loaded ? (
    <List listId={listId} view={kept} status="kept" />
  ) : (
    <List listId={listId} view={use(loaded ?? view)} status="fresh" />
  );
};

export const ListPane = ({ listId, view }: PaneProps) => (
  <Suspense key={listId} fallback={<LoadingList />}>
    <Content listId={listId} view={view} />
  </Suspense>
);
