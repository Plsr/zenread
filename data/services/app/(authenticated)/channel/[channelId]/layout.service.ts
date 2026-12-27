import { getChannels, openChannel } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";

// Without a channel if the user does not follow it. Undefined if signed out.
export const getChannelLayout = async (channelId: number) => {
  const userId = await getUserId();
  if (!userId) return;

  return {
    channels: await getChannels(userId),
    channel: await openChannel(userId, channelId),
  };
};
