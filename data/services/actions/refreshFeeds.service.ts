import { refreshDueBriefly } from "@/data/context/refresh";
import { getUserId } from "@/data/context/session";
import { markFeedsDue } from "@/data/repositories/feeds.repo";
import type { Result } from "@/lib/types";

export const refreshFeeds = async (): Promise<
  Result<null, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await markFeedsDue(userId);
  await refreshDueBriefly();
  return { data: null };
};
