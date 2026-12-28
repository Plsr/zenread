"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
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
  const [failed, setFailed] = useState(false);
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
    <div className="space-y-2">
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
          setFailed(false);
          startTransition(async () => {
            try {
              await markUnread(list, itemId);
            } catch (error) {
              unstable_rethrow(error); // the redirect
              leaving.current = false;
              report(itemId, true);
              setFailed(true);
            }
          });
        }}
      >
        Mark as unread
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          That did not work. Try again
        </p>
      )}
    </div>
  );
};
