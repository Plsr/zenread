import { cache } from "react";
import { feedName } from "@/lib/feeds/display";
import { listChannels } from "@/data/repositories/channels.repo";
import type { SidebarChannel } from "@/lib/types";

// Once per request, though a layout and its page both ask.
export const getChannels = cache(listChannels);

// For every page that shows the feeds next to its content
export const getSidebar = async (userId: string): Promise<SidebarChannel[]> =>
  (await getChannels(userId)).map((channel) => ({
    id: channel.id,
    name: feedName(channel),
    unread: channel.unread,
    broken: channel.broken,
  }));
