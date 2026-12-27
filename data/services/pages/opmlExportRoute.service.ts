import { getChannels } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { feedName } from "@/lib/feeds/display";
import { toOpml } from "@/lib/feeds/opml";
import type { Result } from "@/lib/types";

// Returns the content of the file.
export const getOpmlExportRoute = async (): Promise<
  Result<string, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const channels = await getChannels(userId);
  return {
    data: toOpml(
      channels.map((channel) => ({ name: feedName(channel), url: channel.url }))
    ),
  };
};
