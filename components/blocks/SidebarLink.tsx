"use client";

import { ExclamationTriangleIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import { useParams } from "next/navigation";
import { closeFeeds } from "@/lib/focus";
import { withoutHidden } from "@/lib/list";

export const SidebarLink = ({
  list,
  name,
  unread,
  warning,
  icon,
  isFolder,
}: {
  list: string; // see lib/list.ts
  name: string;
  unread?: number | null; // not shown if null or 0
  warning?: string; // for screen readers, others see an icon
  icon?: React.ReactNode;
  isFolder?: boolean;
}) => (
  <Link
    href={`/channel/${list}`}
    title={name}
    aria-current={withoutHidden(String(useParams().listId)) === list ? "true" : undefined}
    onClick={closeFeeds}
    className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-3 py-2 text-sm -outline-offset-2 hover:bg-accent/60 aria-[current]:bg-accent ${
      isFolder ? "font-semibold" : "aria-[current]:font-medium"
    }`}
  >
    {icon}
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
