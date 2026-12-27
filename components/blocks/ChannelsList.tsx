import { BookmarkIcon, ExclamationTriangleIcon, MagnifyingGlassIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import type { Sidebar } from "@/lib/types";
import { Button } from "../ui/button";
import { AccountDialog } from "./AccountDialog";
import { AddChannel } from "./AddChannel";
import { FeedMenu } from "./FeedMenu";
import { RefreshButton } from "./RefreshButton";

// A column on large screens, a compact top bar with scrolling feeds below lg.
export const ChannelsList = ({
  sidebar: { channels, account },
  current,
}: {
  sidebar: Sidebar;
  current?: number | "saved"; // the channel id
}) => {
  return (
    <aside className="flex shrink-0 flex-wrap items-center gap-2 border-b p-3 lg:min-h-0 lg:flex-col lg:flex-nowrap lg:items-stretch lg:border-r lg:border-b-0">
      <div className="mr-auto flex items-center gap-1 lg:mr-0 lg:justify-between">
        <span className="px-1 font-semibold lg:px-3">zenread</span>
        <Button variant="ghost" size="icon" className="size-9 lg:ml-auto" asChild>
          <Link href="/search" aria-label="Search" title="Search">
            <MagnifyingGlassIcon className="size-4" />
          </Link>
        </Button>
        <RefreshButton />
      </div>
      <nav
        // FeedMenu moves focus here once a feed is gone.
        id="feeds"
        tabIndex={-1}
        aria-label="Feeds"
        // relative, or hidden text for screen readers widens the page on phones.
        className="relative order-last w-full -outline-offset-2 min-w-0 overflow-x-auto overscroll-contain lg:order-none lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        <ul className="flex gap-1 lg:flex-col">
          <li className="shrink-0">
            <Link
              href="/channel/saved"
              aria-current={current === "saved" ? "true" : undefined}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm -outline-offset-2 hover:bg-accent/60 aria-[current]:bg-accent aria-[current]:font-medium"
            >
              <BookmarkIcon className="size-4 shrink-0" />
              Saved
            </Link>
          </li>
          {channels.map((channel) => (
            <li key={channel.id} className="flex shrink-0 items-center max-lg:max-w-60">
              <Link
                href={`/channel/${channel.id}`}
                title={channel.name}
                aria-current={channel.id === current ? "true" : undefined}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-3 py-2 text-sm -outline-offset-2 hover:bg-accent/60 aria-[current]:bg-accent aria-[current]:font-medium"
              >
                <bdi className="min-w-0 flex-1 truncate">{channel.name}</bdi>
                {channel.broken && (
                  <>
                    <ExclamationTriangleIcon
                      aria-hidden
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span className="sr-only">(not updating)</span>
                  </>
                )}
                {channel.unread && (
                  <span className="text-xs font-normal tabular-nums text-foreground/70">
                    {channel.unread}
                    <span className="sr-only"> unread</span>
                  </span>
                )}
              </Link>
              <FeedMenu
                id={channel.id}
                name={channel.name}
                isOpen={channel.id === current}
              />
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-col">
        <AddChannel />
      </div>
      {/* On phones, as wide as fits next to the buttons in the same row. */}
      <div className="flex flex-col max-lg:max-w-[calc(100vw-17.75rem)] lg:border-t lg:pt-2">
        <AccountDialog {...account} />
      </div>
    </aside>
  );
};
