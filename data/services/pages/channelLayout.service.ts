import { getChannelDetails } from "@/data/context/channelDetails";
import { getSidebar } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import type { ChannelDetails, Result, SidebarChannel } from "@/lib/types";

// Without a channel if the user does not follow it: the sidebar still shows.
export const getChannelLayout = async (
  channelId: number
): Promise<
  Result<{ sidebar: SidebarChannel[]; channel?: ChannelDetails }, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  return {
    data: {
      sidebar: await getSidebar(userId),
      channel: await getChannelDetails(userId, channelId),
    },
  };
};
