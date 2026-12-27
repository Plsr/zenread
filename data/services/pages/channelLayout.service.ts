import { getChannelDetails } from "@/data/context/channelDetails";
import { getSidebar } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";

// Without a channel if the user does not follow it. Undefined if signed out.
export const getChannelLayout = async (channelId: number) => {
  const userId = await getUserId();
  if (!userId) return;

  return {
    sidebar: await getSidebar(userId),
    channel: await getChannelDetails(userId, channelId),
  };
};
