import { cache } from "react";
import { listChannels } from "@/data/repositories/channels.repo";
import { listItems } from "@/data/repositories/items.repo";
import type { OpenChannel } from "@/lib/types";

// Once per request, though a layout and its page both ask.
export const getChannels = cache(listChannels);

// Undefined if the user does not follow it.
export const openChannel = async (
  userId: string,
  channelId: number
): Promise<OpenChannel | undefined> => {
  const channel = (await getChannels(userId)).find(({ id }) => id === channelId);
  return channel && { ...channel, items: listItems(userId, channelId) };
};
