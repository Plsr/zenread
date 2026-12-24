"use client";

import { useEffect, useRef, useTransition } from "react";
import { markRead, markUnread } from "@/actions";
import { Button } from "../ui/button";
import { READ_EVENT } from "./ItemsList";

type Props = {
  list?: string; // to go back to after "Mark as unread"; without it, no button
  itemId: number;
  read: boolean;
};

export const report = (id: number, read: boolean) =>
  window.dispatchEvent(new CustomEvent(READ_EVENT, { detail: { id, read } }));

// Marks the article read when it is opened, and offers to undo that.
export const ReadState = ({ list, itemId, read }: Props) => {
  const [pending, startTransition] = useTransition();
  const opened = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
    // Only on opening: not again while "Mark as unread" is under way.
    if (opened.current || leaving.current) return;
    opened.current = true;
    if (read) return;
    report(itemId, true);
    // If it fails the article stays unread, and stays on screen.
    startTransition(() =>
      markRead(itemId).catch(() => {
        report(itemId, false);
      })
    );
  }, [itemId, read]);

  // "Mark as unread" closes the article, so focus moves to its place in the list.
  useEffect(
    () => () => {
      if (leaving.current) document.getElementById(`item-${itemId}`)?.focus();
    },
    [itemId]
  );

  if (list === undefined) return null;

  return (
    <Button
      id="mark-unread"
      variant="outline"
      size="sm"
      className="aria-disabled:opacity-50"
      aria-disabled={pending}
      onClick={() => {
        if (pending) return;
        leaving.current = true;
        report(itemId, false);
        startTransition(() => markUnread(list, itemId));
      }}
    >
      Mark as unread
    </Button>
  );
};
