import { BookmarkIcon, MagnifyingGlassIcon } from "@heroicons/react/16/solid";
import Link from "next/link";
import { getChannels, getFolders } from "@/lib/database";
import { Button } from "../ui/button";
import { AddChannel } from "./AddChannel";
import { feedName } from "./feed";
import { FeedMenu } from "./FeedMenu";
import { RefreshButton } from "./RefreshButton";
import { SidebarFolder } from "./SidebarFolder";
import { SidebarLink } from "./SidebarLink";

type Channels = Awaited<ReturnType<typeof getChannels>>;

const totalUnread = (channels: Channels) =>
  channels.reduce((sum, { unread }) => sum + (unread ?? 0), 0);

// A column on large screens. Below lg a top bar, whose button opens the feeds.
export const ChannelsList = async () => {
  const [channels, folders] = await Promise.all([getChannels(), getFolders()]);

  const feedsIn = (folderId: number | null) =>
    channels
      .filter((channel) => channel.folder_id === folderId)
      .map((channel) => (
        <li key={channel.id} className="flex items-center">
          <SidebarLink
            list={String(channel.id)}
            name={feedName(channel)}
            unread={channel.unread}
            warning={
              channel.broken
                ? "not updating"
                : channel.left_out
                  ? "new articles are missing"
                  : undefined
            }
          />
          <FeedMenu
            id={channel.id}
            name={feedName(channel)}
            folderId={folderId}
            folders={folders}
            inAll={channel.in_all}
            hideAfterDays={channel.hide_after_days}
          />
        </li>
      ));

  return (
    <aside className="flex shrink-0 items-center gap-2 border-b p-3 lg:min-h-0 lg:flex-col lg:items-stretch lg:border-r lg:border-b-0">
      <div className="flex flex-1 flex-wrap items-center gap-1 lg:flex-none lg:justify-between">
        <span className="px-1 font-semibold lg:px-3">zenread</span>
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
        className="inset-x-3 top-16 bottom-3 h-auto w-auto flex-col gap-2 rounded-md border bg-background p-2 text-foreground shadow-md -outline-offset-2 open:flex lg:static lg:flex lg:min-h-0 lg:flex-1 lg:rounded-none lg:border-0 lg:p-0 lg:shadow-none"
      >
        {/* relative, or hidden text for screen readers widens the page. */}
        <ul className="relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain">
          {channels.length > 0 && (
            <li className="flex">
              <SidebarLink
                list="all"
                name="All"
                unread={totalUnread(channels.filter((channel) => channel.in_all))}
              />
            </li>
          )}
          <li className="flex">
            <SidebarLink
              list="saved"
              name="Saved"
              icon={<BookmarkIcon className="size-4 shrink-0" />}
            />
          </li>
          {folders.map((folder) => {
            const feeds = channels.filter(({ folder_id }) => folder_id === folder.id);
            return (
              <SidebarFolder
                key={folder.id}
                folder={folder}
                unread={totalUnread(feeds)}
                // It may be collapsed.
                warning={
                  feeds.some(({ broken, left_out }) => broken || left_out)
                    ? "has a feed with a problem"
                    : undefined
                }
              >
                {feedsIn(folder.id)}
              </SidebarFolder>
            );
          })}
          {feedsIn(null)}
        </ul>
        <AddChannel />
        <div className="flex flex-col border-t pt-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/account">Account</Link>
          </Button>
        </div>
      </nav>
    </aside>
  );
};
