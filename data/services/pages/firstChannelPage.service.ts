import { getChannelDetails } from "@/data/context/channelDetails";
import { getSidebar } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import type { ChannelDetails, Result, SidebarChannel } from "@/lib/types";

// The page at /channel, which opens the first feed. Without a channel if there
// are no feeds.
export const getFirstChannelPage = async (): Promise<
  Result<{ sidebar: SidebarChannel[]; channel?: ChannelDetails }, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const sidebar = await getSidebar(userId);
  return {
    data: {
      sidebar,
      channel: sidebar[0] && (await getChannelDetails(userId, sidebar[0].id)),
    },
  };
};
