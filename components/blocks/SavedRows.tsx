"use client";

import Link from "next/link";
import type { SavedArticle } from "@/lib/types";
import { EntryActions } from "./EntryActions";
import { ArticleDate } from "./feed";
import type { ListStatus } from "./ListPane";
import { ListRows } from "./ListRows";
import { useNext } from "./useNext";

export const SavedRows = ({
  articles,
  status,
}: {
  articles: SavedArticle[];
  status: ListStatus;
}) => {
  const { openId, nextId } = useNext(articles.map(({ id }) => id));

  return (
    <ListRows listId="saved" status={status}>
      {articles.map(({ id, title, feedName, date, excerpt }) => (
        <li
          key={id}
          className="hover:bg-accent/50 has-[[aria-current]]:bg-accent/80 has-[[aria-current]]:shadow-[inset_3px_0_hsl(var(--mark))]"
        >
          <Link
            id={`item-${id}`}
            href={`/channel/saved/${id}`}
            aria-current={openId === id ? "page" : undefined}
            data-next={nextId === id || undefined}
            className="relative block pr-4 pl-7 py-3 wrap-anywhere -outline-offset-2"
          >
            <h3 dir="auto" className="mb-1 font-serif font-medium leading-snug">
              {title}
            </h3>
            <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <bdi>{feedName}</bdi>
              <ArticleDate date={date} />
            </div>
            {excerpt && (
              <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                {excerpt}
              </p>
            )}
          </Link>
          {openId === id && <EntryActions list="saved" itemId={id} saved />}
        </li>
      ))}
    </ListRows>
  );
};
