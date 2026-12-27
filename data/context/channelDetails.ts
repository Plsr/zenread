import { formatDistanceToNow } from "date-fns";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import { listItems } from "@/data/repositories/items.repo";
import type { ChannelDetails } from "@/lib/types";
import { getChannels } from "./channels";

type Channel = Awaited<ReturnType<typeof getChannels>>[number];

const emptyMessage = ({ broken, error, fetched, left_out }: Channel) => {
  if (broken || left_out) return ""; // the page says it already
  if (error) return `Could not load this feed: ${error}.`;
  return fetched
    ? "This feed has no articles yet."
    : "This feed is being loaded. Try refreshing in a moment.";
};

const getList = async (userId: string, channel: Channel) => {
  const items = await listItems(userId, channel.id);
  return {
    articles: items.map((item) => ({
      id: item.id,
      title: articleTitle(item.title),
      excerpt: item.excerpt,
      date: displayDate(item.published_at),
      read: item.read,
    })),
    lastId: items.reduce((last, { id }) => Math.max(last, id), 0),
    hasUnread: items.some((item) => !item.read),
    emptyMessage: items.length === 0 ? emptyMessage(channel) : "",
  };
};

// A feed with its articles. Undefined if the user does not follow it.
export const getChannelDetails = async (
  userId: string,
  channelId: number
): Promise<ChannelDetails | undefined> => {
  const channel = (await getChannels(userId)).find(({ id }) => id === channelId);
  if (!channel) return;

  return {
    id: channel.id,
    name: feedName(channel),
    problem: channel.broken
      ? {
          reason: `${channel.error}`,
          lastWorked:
            channel.succeeded_at &&
            formatDistanceToNow(channel.succeeded_at, { addSuffix: true }),
        }
      : null,
    leftOut: (!channel.broken && channel.left_out) || "",
    list: getList(userId, channel),
  };
};
