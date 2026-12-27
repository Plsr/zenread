import { refreshDueBriefly } from "@/data/context/refresh";
import { getUserId } from "@/data/context/session";
import { listChannels } from "@/data/repositories/channels.repo";
import { markFeedDue } from "@/data/repositories/feeds.repo";

// Returns what to tell the user, empty if the feed works again.
export const retryFeed = async (channelId: number) => {
  const userId = await getUserId();
  if (!userId) return "Please sign in first.";

  if (!(await markFeedDue(userId, channelId))) {
    return "Tried less than a minute ago. Please wait a moment.";
  }
  const isDone = await refreshDueBriefly();

  const channel = (await listChannels(userId)).find(({ id }) => id === channelId);
  if (!channel?.broken) return "";
  return isDone
    ? "Tried just now, still not working."
    : "This takes longer than usual. Reload the page in a minute.";
};
