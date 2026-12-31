"use client";

import { startTransition, useEffect, useRef } from "react";
import { markRead } from "@/actions";
import { report } from "@/lib/itemChange";

// Marks the article read when it is opened.
export const MarkRead = ({ itemId, read }: { itemId: number; read: boolean }) => {
  const opened = useRef(false);

  useEffect(() => {
    // Only on opening: not again while "Mark as unread" is under way.
    if (opened.current) return;
    opened.current = true;
    if (read) return;
    report(itemId, { read: true });
    // If it fails the article stays unread, and stays on screen.
    startTransition(() =>
      markRead(itemId).catch(() => {
        report(itemId, { read: false });
      })
    );
  }, [itemId, read]);

  return null;
};
