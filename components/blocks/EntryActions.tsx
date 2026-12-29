"use client";

import { useEffect, useRef } from "react";
import { SaveButton } from "./SaveButton";
import { UnreadButton } from "./UnreadButton";

type Props = { list: string; itemId: number; saved: boolean };

// The buttons of the open article, below its row in the list. They cannot be in
// the row itself, which is a link.
export const EntryActions = ({ list, itemId, saved }: Props) => {
  const ref = useRef<HTMLDivElement>(null);

  // They make the last visible row taller than what is on screen.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    // ArticleBar has the buttons if there is no element marked data-entry.
    <div ref={ref} data-entry className="flex flex-wrap gap-1 pr-4 pb-2 pl-5">
      <SaveButton itemId={itemId} saved={saved} />
      {/* Saved articles have no unread marks. */}
      {list !== "saved" && <UnreadButton list={list} itemId={itemId} />}
    </div>
  );
};
