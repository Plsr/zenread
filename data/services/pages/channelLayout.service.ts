import { getChannelDetails } from "@/data/context/channelDetails";
import { getSidebar } from "@/data/context/channels";
import { getUser } from "@/data/context/session";
import type { ChannelDetails, Result, Sidebar } from "@/lib/types";

// Without a channel if the user does not follow it: the sidebar still shows.
export const getChannelLayout = async (
  channelId: number
): Promise<
  Result<{ sidebar: Sidebar; channel?: ChannelDetails }, "unauthenticated">
> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };

  return {
    data: {
      sidebar: await getSidebar(user),
      channel: await getChannelDetails(user.id, channelId),
    },
  };
};
