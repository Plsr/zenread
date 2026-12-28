import { getChannels } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import type { Result } from "@/lib/types";

// The page at /channel, which only shows something if there are no feeds yet.
export const getChannelPage = async (): Promise<
  Result<{ hasFeeds: boolean }, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  return { data: { hasFeeds: (await getChannels(userId)).length > 0 } };
};
