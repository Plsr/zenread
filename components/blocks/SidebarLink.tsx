"use client";

import { ExclamationTriangleIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import type { DragEventHandler } from "react";
import { closeFeeds } from "@/lib/focus";
import { withoutHidden } from "@/lib/list";
import { FeedIcon } from "./FeedIcon";

export const SidebarLink = ({
  list,
  name,
  icon,
  unread,
  warning,
  isFolder,
  onDragStart,
  onDragEnd,
}: {
  list: string; // see lib/list.ts, or another page in /channel
  name: string;
  icon?: string; // of a feed, empty if it has none
  unread?: number; // not shown if 0
  warning?: string; // may be empty; for screen readers, others see an icon
  isFolder?: boolean;
  onDragStart?: DragEventHandler<HTMLAnchorElement>;
  onDragEnd?: DragEventHandler<HTMLAnchorElement>;
}) => {
  const { listId } = useParams();
  const pathname = usePathname();
  const href = `/channel/${list}`;
  const isOpen = withoutHidden(String(listId)) === list || pathname === href;

  return (
    <Link
      href={href}
      title={name}
      aria-current={isOpen ? "true" : undefined}
      onClick={closeFeeds}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-3 py-2 text-sm -outline-offset-2 hover:bg-background/50 aria-[current]:bg-background aria-[current]:shadow-xs ${
        isFolder ? "font-semibold" : "aria-[current]:font-medium"
      }`}
    >
      {icon !== undefined && <FeedIcon name={name} icon={icon} />}
      <bdi className="min-w-0 flex-1 truncate">{name}</bdi>
      {warning && (
        <>
          <ExclamationTriangleIcon
            aria-hidden
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <span className="sr-only">({warning})</span>
        </>
      )}
      {!!unread && (
        <span className="text-xs font-normal tabular-nums text-foreground/70">
          {unread}
          <span className="sr-only"> unread</span>
        </span>
      )}
    </Link>
  );
};
