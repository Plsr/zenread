import { refreshDueBriefly } from "@/data/context/refresh";
import { getUserId } from "@/data/context/session";
import { markFeedsDue } from "@/data/repositories/feeds.repo";

export const refreshFeeds = async () => {
  const userId = await getUserId();
  if (!userId) return;

  await markFeedsDue(userId);
  await refreshDueBriefly();
};
