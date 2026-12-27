import { refreshDueBriefly } from "@/data/context/refresh";
import { getUserId } from "@/data/context/session";
import { listChannels } from "@/data/repositories/channels.repo";
import { markFeedDue } from "@/data/repositories/feeds.repo";
import type { Result } from "@/lib/types";

export const retryFeed = async (
  channelId: number
): Promise<
  Result<null, "unauthenticated" | "too-soon" | "still-failing" | "still-loading">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  // At most once a minute
  if (!(await markFeedDue(userId, channelId))) return { error: "too-soon" };

  const isDone = await refreshDueBriefly();

  const channel = (await listChannels(userId, null)).find(({ id }) => id === channelId);
  if (!channel?.broken) return { data: null };
  return { error: isDone ? "still-failing" : "still-loading" };
};
