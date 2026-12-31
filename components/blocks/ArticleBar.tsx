"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button, buttonClass } from "../ui/button";
import { SaveButton, UnreadButton } from "./ArticleActions";

type Props = {
  listName?: string;
  article?: { id: number; saved: boolean }; // missing while it loads
};

// Below an article. On large screens the buttons are in the list instead, unless
// the article is not in it, for example when it was opened from the search.
export const ArticleBar = ({ listName = "Back", article }: Props) => {
  const { listId, itemId } = useParams<{ listId: string; itemId: string }>();
  const leaving = useRef(false);

  // Back to the place in the list, which "Next" may have moved far down.
  useEffect(
    () => () => {
      if (leaving.current) document.getElementById(`item-${itemId}`)?.focus();
    },
    [itemId]
  );

  return (
    <nav
      id="article-bar" // FeedsList shows here why "Next" failed
      aria-label="Article"
      className={cn(
        "relative flex shrink-0 items-center border-t px-2 py-1",
        article ? "lg:group-has-[[data-entry]]/reader:hidden" : "lg:hidden"
      )}
    >
      <Link
        href={`/channel/${listId}`}
        onNavigate={() => {
          leaving.current = true;
        }}
        className={buttonClass({
          variant: "ghost",
          className: "h-11 min-w-0 shrink justify-start gap-1 px-2 lg:hidden",
        })}
      >
        <ChevronLeftIcon className="size-4 shrink-0" />
        <bdi className="truncate">{listName}</bdi>
      </Link>
      <div className="ml-auto flex shrink-0 items-center lg:ml-0">
        {article && (
          <>
            <SaveButton bar itemId={article.id} saved={article.saved} />
            {listId !== "saved" && <UnreadButton bar listId={listId} itemId={article.id} />}
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          // The list marks what comes next: an article, or its button "Show more".
          className="invisible h-11 gap-1 px-2 group-has-[[data-next]]/reader:visible group-has-[[data-next][aria-disabled=true]]/reader:opacity-50 lg:hidden"
          onClick={() => {
            document.querySelector("main")?.focus(); // this bar is replaced
            document.querySelector<HTMLElement>("[data-next]")?.click();
          }}
        >
          Next<span className="sr-only"> article</span>
          <ChevronRightIcon className="size-4" />
        </Button>
      </div>
    </nav>
  );
};
