import { createHash } from "node:crypto";
import { getChannels, getFolders } from "@/data/context/channels";
import { getMutes } from "@/data/context/mutes";
import { getUser } from "@/data/context/session";
import { getSettings } from "@/data/context/settings";
import { feedName } from "@/lib/feeds/display";
import type { Result, Sidebar, SidebarFeed } from "@/lib/types";

const totalUnread = (feeds: { unread: number | null }[]) =>
  feeds.reduce((sum, { unread }) => sum + (unread ?? 0), 0);

export const getReaderLayout = async (): Promise<
  Result<Sidebar, "unauthenticated">
> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };

  const [channels, folders, settings, mutes] = await Promise.all([
    getChannels(user.id),
    getFolders(user.id),
    getSettings(user.id),
    getMutes(user.id),
  ]);
  const { showCounts, shortcuts, unreadOnly } = settings;
  const feedsIn = (folderId: number | null): SidebarFeed[] =>
    channels
      .filter((channel) => channel.folder_id === folderId)
      .map((channel) => ({
        id: channel.id,
        name: feedName(channel),
        icon: channel.icon_version
          ? `/feed-icon/${channel.id}?v=${channel.icon_version}`
          : "",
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
    data: {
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
      listsVersion: createHash("sha256")
        .update(
          JSON.stringify([
            user.id,
            unreadOnly,
            showCounts,
            mutes.map(({ id }) => id),
            folders.map(({ id, name }) => [id, name]),
            channels.map((channel) => [
              channel.id,
              feedName(channel),
              channel.folder_id,
              channel.in_all,
              channel.hide_after_days,
            ]),
          ])
        )
        .digest("base64"),
      account: { email: user.email, showCounts, shortcuts },
    },
  };
};
