import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import { type List, parseList } from "@/lib/list";
import type { ListRow } from "@/lib/types";
import { listChannels } from "@/data/repositories/channels.repo";
import { listItems } from "@/data/repositories/items.repo";
import { getChannels, getFolders } from "./channels";

// The name of the list, or undefined if the user has no such list.
export const getListName = async (userId: string, listId: string) => {
  if (listId === "saved") return "Saved";
  const list = parseList(listId);
  if (!list) return;
  if (list.channelId !== null) {
    const channel = (await getChannels(userId)).find(({ id }) => id === list.channelId);
    return channel && feedName(channel);
  }
  if (list.folderId !== null) {
    return (await getFolders(userId)).find(({ id }) => id === list.folderId)?.name;
  }
  return "All";
};

// One page of a list. Pass the last article shown to get the ones after it.
export const getRows = async (
  userId: string,
  list: List,
  unreadOnly: boolean,
  mutedIds: number[],
  after?: { id: number; sort: number }
): Promise<{ rows: ListRow[]; more: boolean }> => {
  const { items, more } = await listItems(userId, list, unreadOnly, mutedIds, after);
  // Within a single feed its name would repeat on every row.
  // The first page shares the sidebar's list. Later ones need no unread counts, and so
  // no muted words, which can take long to find.
  const channels =
    list.channelId !== null
      ? []
      : await (after ? listChannels(userId, null) : getChannels(userId));
  const names = new Map(channels.map((channel) => [channel.id, feedName(channel)]));

  return {
    rows: items.map((item) => ({
      id: item.id,
      sort: item.sort,
      feedName: names.get(item.channel_id) ?? "",
      title: articleTitle(item.title),
      excerpt: item.excerpt,
      date: displayDate(item.published_at),
      read: item.read,
      saved: item.saved,
    })),
    more,
  };
};
