"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { SavedArticle } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ScrollArea } from "../ui/scroll-area";
import { SaveButton, UnreadButton } from "./ArticleActions";
import { ArticleMeta } from "./ArticleMeta";

// Where a list comes from: "kept" since the last visit while the server sends it
// again, the same before the page itself is there, or the server.
export type ListStatus = "loading" | "kept" | "fresh";

// Without `read`, the row shows neither, and has no button for it.
type Row = SavedArticle & { read?: boolean; saved: boolean };

// The open article of a list, and the one that follows it. If the open one is
// not in the list any more, that is the one that took its place. If it never
// was, its place is unknown, and only `start` can say where to go on.
export const useNext = (ids: number[], start?: number) => {
  const openId = Number(useParams().itemId ?? 0); // 0 if there is none
  const index = ids.indexOf(openId);
  const [seen, setSeen] = useState({ id: 0, index: 0 }); // the last one in the list
  if (index >= 0 && (seen.id !== openId || seen.index !== index)) {
    setSeen({ id: openId, index });
  }

  const next = index >= 0 ? index + 1 : seen.id === openId ? seen.index : start;
  return {
    openId,
    nextId: next === undefined ? undefined : ids[next],
    atEnd: next !== undefined && next >= ids.length,
  };
};

// Below the row of the open article, not in it: that is a link. ArticleBar has
// the buttons if there is no element marked data-entry.
const EntryActions = ({ listId, row }: { listId: string; row: Row }) => {
  const ref = useRef<HTMLDivElement>(null);
  // They make the last visible row taller than what is on screen.
  useEffect(() => {
    // Not returned: in some browsers it is a promise, which React would call.
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <div ref={ref} data-entry className="flex flex-wrap gap-1 pr-4 pb-2 pl-5">
      <SaveButton itemId={row.id} saved={row.saved} />
      {row.read !== undefined && <UnreadButton listId={listId} itemId={row.id} />}
    </div>
  );
};

const ArticleRow = ({
  listId,
  row,
  isOpen,
  isNext,
}: {
  listId: string;
  row: Row;
  isOpen: boolean;
  isNext: boolean;
}) => {
  const { id, read, title, feedName, date, excerpt } = row;
  const titleClass =
    read === false ? "font-semibold" : read && !isOpen ? "text-foreground/70" : "font-medium";

  return (
    <li className="hover:bg-accent/50 has-[[aria-current]]:bg-accent/80 has-[[aria-current]]:shadow-[inset_3px_0_hsl(var(--mark))]">
      <Link
        id={`item-${id}`}
        href={`/channel/${listId}/${id}`}
        aria-current={isOpen ? "page" : undefined}
        data-next={isNext || undefined}
        data-read={read || undefined}
        className="relative block pr-4 pl-7 py-3 wrap-anywhere -outline-offset-2"
      >
        {read === false && (
          <>
            <span
              aria-hidden
              className="absolute top-[1.3125rem] left-3 size-1.5 rounded-full bg-mark/75"
            />
            <span className="sr-only">Unread</span>
          </>
        )}
        <h3 dir="auto" className={cn("mb-1 font-serif leading-snug", titleClass)}>
          {title}
        </h3>
        <ArticleMeta feedName={feedName} date={date} />
        {excerpt && (
          <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
            {excerpt}
          </p>
        )}
      </Link>
      {isOpen && <EntryActions listId={listId} row={row} />}
    </li>
  );
};

// How far a list was scrolled before the page around it was there, which
// replaces it.
let scrolled = { listId: "", top: 0 };

export const ArticleRows = ({
  listId,
  status,
  rows,
  next: { openId, nextId },
  children,
}: {
  listId: string;
  status: ListStatus;
  rows: Row[];
  next: ReturnType<typeof useNext>;
  children?: ReactNode; // after the last row
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const isLoading = status === "loading";

  useLayoutEffect(() => {
    if (!isLoading && scrolled.listId === listId && ref.current) {
      ref.current.scrollTop = scrolled.top;
    }
    scrolled = { listId: "", top: 0 };
  }, [isLoading, listId]);

  return (
    <ScrollArea
      ref={ref}
      onScroll={(event) => {
        if (isLoading) scrolled = { listId, top: event.currentTarget.scrollTop };
      }}
    >
      <ul className="divide-y">
        {rows.map((row) => (
          <ArticleRow
            key={row.id}
            listId={listId}
            row={row}
            isOpen={row.id === openId}
            isNext={row.id === nextId}
          />
        ))}
        {children}
      </ul>
    </ScrollArea>
  );
};
