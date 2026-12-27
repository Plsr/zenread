import { getChannels, openChannel } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";

// Opens the first feed, if there is any. Undefined if signed out.
export const getChannelPage = async () => {
  const userId = await getUserId();
  if (!userId) return;

  const channels = await getChannels(userId);
  return {
    channels,
    channel: channels[0] && (await openChannel(userId, channels[0].id)),
  };
};
