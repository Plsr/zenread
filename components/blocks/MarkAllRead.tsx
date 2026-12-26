"use client";

import { useTransition } from "react";
import { markAllRead } from "@/actions";
import { Button } from "../ui/button";

type Props = { channelId: number; lastId: number; hasUnread: boolean };

export const MarkAllRead = ({ channelId, lastId, hasUnread }: Props) => {
  const [pending, startTransition] = useTransition();
  const disabled = pending || !hasUnread;

  // aria-disabled, because a disabled button would lose the keyboard focus.
  return (
    <Button
      variant="ghost"
      size="sm"
      className="shrink-0 text-xs aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) startTransition(() => markAllRead(channelId, lastId));
      }}
    >
      Mark all as read
    </Button>
  );
};
