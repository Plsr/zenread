import { getChannels, getFolders } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { getSettings } from "@/data/context/settings";
import { feedName } from "@/lib/feeds/display";
import type { Result, Sidebar, SidebarFeed } from "@/lib/types";

const totalUnread = (feeds: { unread: number | null }[]) =>
  feeds.reduce((sum, { unread }) => sum + (unread ?? 0), 0);

const getSidebar = async (userId: string): Promise<Sidebar> => {
  const [channels, folders] = await Promise.all([
    getChannels(userId),
    getFolders(userId),
  ]);
  const feedsIn = (folderId: number | null): SidebarFeed[] =>
    channels
      .filter((channel) => channel.folder_id === folderId)
      .map((channel) => ({
        id: channel.id,
        name: feedName(channel),
        unread: channel.unread ?? 0,
        warning: channel.broken
          ? "not updating"
          : channel.left_out
            ? "new articles are missing"
            : "",
        inAll: channel.in_all,
        hideAfterDays: channel.hide_after_days,
      }));

  return {
    hasFeeds: channels.length > 0,
    unread: totalUnread(channels.filter((channel) => channel.in_all)),
    folders: folders.map(({ id, name, collapsed }) => {
      const feeds = feedsIn(id);
      return {
        id,
        name,
        collapsed,
        unread: totalUnread(feeds),
        // It may be collapsed.
        warning: feeds.some((feed) => feed.warning)
          ? "has a feed with a problem"
          : "",
        feeds,
      };
    }),
    feeds: feedsIn(null),
  };
};

// The shortcuts are on or off for all lists.
export const getReaderLayout = async (): Promise<
  Result<{ sidebar: Sidebar; shortcuts: boolean }, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const { shortcuts } = await getSettings(userId);
  return { data: { sidebar: await getSidebar(userId), shortcuts } };
};
