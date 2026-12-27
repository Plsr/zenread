import { cache } from "react";
import { feedName } from "@/lib/feeds/display";
import { listChannels } from "@/data/repositories/channels.repo";
import { getShowCounts } from "@/data/repositories/settings.repo";
import type { Sidebar } from "@/lib/types";

// Once per request, though a layout and its page both ask.
export const getChannels = cache(listChannels);

// For every page that shows the feeds next to its content
export const getSidebar = async (user: {
  id: string;
  email: string;
}): Promise<Sidebar> => {
  const [channels, showCounts] = await Promise.all([
    getChannels(user.id),
    getShowCounts(user.id),
  ]);
  return {
    channels: channels.map((channel) => ({
      id: channel.id,
      name: feedName(channel),
      unread: channel.unread,
      broken: channel.broken,
    })),
    account: { email: user.email, showCounts },
  };
};
