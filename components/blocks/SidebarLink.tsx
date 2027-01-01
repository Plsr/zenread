"use client";

import { ExclamationTriangleIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import type { DragEventHandler } from "react";
import { closeFeeds } from "@/lib/focus";
import { withoutHidden } from "@/lib/list";
import { cn } from "@/lib/utils";

// The icon of the feed's site, or the first letter of its name. Decorative: the
// name is next to it.
const FeedIcon = ({ name, icon }: { name: string; icon: string }) =>
  icon ? (
    // Many icons are black on nothing, so in dark mode they lie on a light
    // square. scheme-light keeps SVGs from switching to white ones.
    // eslint-disable-next-line @next/next/no-img-element -- tiny, and private to the user
    <img
      src={icon}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="size-4 shrink-0 rounded-[3px] object-contain scheme-light dark:bg-white/90"
    />
  ) : (
    <span
      aria-hidden
      className="flex size-4 shrink-0 items-center justify-center rounded-[3px] bg-foreground/10 font-serif text-[0.6875rem] leading-none font-semibold text-foreground/80"
    >
      {name.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase()}
    </span>
  );

export const SidebarLink = ({
  list,
  name,
  icon,
  unread = 0,
  warning,
  isFolder = false,
  ...drag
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
      className={cn(
        "flex min-w-0 flex-1 items-center gap-2 rounded-md px-3 py-2 text-sm -outline-offset-2 hover:bg-background/40 aria-[current]:bg-background/60 dark:aria-[current]:bg-background",
        isFolder ? "font-semibold" : "aria-[current]:font-medium"
      )}
      {...drag}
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
      {unread > 0 && (
        <span className="text-xs font-normal tabular-nums text-foreground/70">
          {unread}
          <span className="sr-only"> unread</span>
        </span>
      )}
    </Link>
  );
};
