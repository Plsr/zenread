import { MagnifyingGlassIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import type { Sidebar } from "@/lib/types";
import { Button } from "../ui/button";
import { AccountDialog } from "./AccountDialog";
import { AddChannel } from "./AddChannel";
import { RefreshButton } from "./RefreshButton";
import { SidebarFeeds } from "./SidebarFeeds";
import { SidebarLink } from "./SidebarLink";

// A column on large screens. Below lg a top bar, whose button opens the feeds.
export const ChannelsList = ({ sidebar }: { sidebar: Sidebar }) => {
  return (
    <aside className="flex shrink-0 items-center gap-2 p-3 lg:min-h-0 lg:flex-col lg:items-stretch">
      <div className="flex flex-1 flex-wrap items-center gap-1 lg:flex-none lg:justify-between">
        <span className="px-1 font-serif text-lg font-semibold lg:px-3">zenread</span>
        <Button variant="ghost" size="icon" className="size-9 lg:ml-auto" asChild>
          <Link href="/search" aria-label="Search" title="Search">
            <MagnifyingGlassIcon className="size-4" />
          </Link>
        </Button>
        <RefreshButton />
      </div>
      <Button
        id="feeds-button"
        variant="outline"
        size="sm"
        className="lg:hidden"
        popoverTarget="feeds"
      >
        Feeds
      </Button>
      <nav
        // focusFirst moves focus here once a feed is gone.
        id="feeds"
        tabIndex={-1}
        aria-label="Feeds"
        popover="auto"
        className="inset-x-3 top-16 bottom-3 h-auto w-auto flex-col gap-2 rounded-lg border bg-desk p-2 text-foreground shadow-sheet -outline-offset-2 open:flex lg:static lg:flex lg:min-h-0 lg:flex-1 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
      >
        {/* relative, or hidden text for screen readers widens the page. */}
        <ul className="relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain">
          {sidebar.hasFeeds && (
            <li className="flex">
              <SidebarLink list="all" name="All" unread={sidebar.unread} />
            </li>
          )}
          <li className="flex">
            <SidebarLink list="saved" name="Saved" />
          </li>
          <li className="mb-3 flex">
            <SidebarLink list="highlights" name="Highlights" />
          </li>
          <SidebarFeeds folders={sidebar.folders} feeds={sidebar.feeds} />
        </ul>
        <AddChannel variant="outline" />
        <div className="flex flex-col border-t border-foreground/15 pt-2">
          <AccountDialog {...sidebar.account} />
        </div>
      </nav>
    </aside>
  );
};
