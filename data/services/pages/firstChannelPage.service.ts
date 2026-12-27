import { getChannelDetails } from "@/data/context/channelDetails";
import { getSidebar } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";

// The page at /channel, which opens the first feed. Without a channel if there
// are no feeds. Undefined if signed out.
export const getFirstChannelPage = async () => {
  const userId = await getUserId();
  if (!userId) return;

  const sidebar = await getSidebar(userId);
  return {
    sidebar,
    channel: sidebar[0] && (await getChannelDetails(userId, sidebar[0].id)),
  };
};
