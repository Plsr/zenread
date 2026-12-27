import { getChannelDetails } from "@/data/context/channelDetails";
import { getSidebar } from "@/data/context/channels";
import { getUser } from "@/data/context/session";
import type { ChannelDetails, Result, Sidebar } from "@/lib/types";

// The page at /channel, which opens the first feed. Without a channel if there
// are no feeds.
export const getFirstChannelPage = async (): Promise<
  Result<{ sidebar: Sidebar; channel?: ChannelDetails }, "unauthenticated">
> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };

  const sidebar = await getSidebar(user);
  const first = sidebar.channels[0];
  return {
    data: {
      sidebar,
      channel: first && (await getChannelDetails(user.id, first.id)),
    },
  };
};
