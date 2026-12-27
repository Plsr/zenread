"use client";

import { useEffect, useRef, useTransition } from "react";
import { markRead, markUnread } from "@/actions";
import { Button } from "../ui/button";

type Props = {
  itemId: number;
  read: boolean;
  channelId?: number; // without it, there is no list to go back to
};

// Marks the article read when it is opened, and offers to undo that in a feed.
export const ReadState = ({ channelId, itemId, read }: Props) => {
  const [pending, startTransition] = useTransition();
  const opened = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
    // Only on opening: not again while "Mark as unread" is under way.
    if (opened.current || leaving.current) return;
    opened.current = true;
    if (read) return;
    // If it fails the article stays unread, and stays on screen.
    startTransition(() => markRead(itemId).catch(() => {}));
  }, [itemId, read]);

  // "Mark as unread" closes the article, so focus moves to its place in the list.
  useEffect(
    () => () => {
      if (leaving.current) document.getElementById(`item-${itemId}`)?.focus();
    },
    [itemId]
  );

  if (channelId === undefined) return null;

  return (
    <Button
      variant="outline"
      size="sm"
      className="aria-disabled:opacity-50"
      aria-disabled={pending}
      onClick={() => {
        if (pending) return;
        leaving.current = true;
        startTransition(() => markUnread(channelId, itemId));
      }}
    >
      Mark as unread
    </Button>
  );
};
