import { formatDistanceToNow } from "date-fns";
import { getChannels } from "@/data/context/channels";
import { getListName, getRows } from "@/data/context/lists";
import { getUserId } from "@/data/context/session";
import { getNewest, listSavedItems } from "@/data/repositories/items.repo";
import { getSettings } from "@/data/repositories/settings.repo";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import { parseList } from "@/lib/list";
import type { ListDetails, Result, SavedArticle } from "@/lib/types";

const getSaved = async (userId: string): Promise<SavedArticle[]> =>
  (await listSavedItems(userId)).map((item) => ({
    id: item.id,
    feedName: feedName(item),
    title: articleTitle(item.title),
    excerpt: item.excerpt,
    date: displayDate(item.published_at),
  }));

// Null if the user has no such list.
const getList = async (userId: string, listId: string): Promise<ListDetails | null> => {
  const list = parseList(listId);
  const title = await getListName(userId, listId);
  if (!list || title === undefined) return null;

  const [all, { unreadOnly, showCounts }] = await Promise.all([
    getChannels(userId),
    getSettings(userId),
  ]);
  const channels = all.filter(
    ({ id, folder_id, in_all }) =>
      (in_all || list.channelId !== null || list.folderId !== null) &&
      (list.channelId === null || id === list.channelId) &&
      (list.folderId === null || folder_id === list.folderId)
  );
  // Before the articles: what arrives in between must not count as seen.
  const { newest, hasUnread, hidden } = await getNewest(userId, list);
  const { rows, more } = await getRows(userId, list, unreadOnly);

  // In a combined list, the sidebar marks the feeds with a problem.
  const single = list.channelId === null ? undefined : channels[0];
  const broken = single?.broken ? single : undefined;
  const leftOut = (!broken && single?.left_out) || "";

  const emptyMessage = () => {
    if (newest.length > 0) {
      return unreadOnly ? "No unread articles." : "No recent articles.";
    }
    if (channels.length === 0 && list.folderId === null) {
      return "All your feeds are left out of this list. Choose “Show and hide” in the options of a feed.";
    }
    if (channels.length === 0) {
      return "No feeds in this folder. Choose “Move to folder” in the options of a feed.";
    }
    if (!single) return "No articles yet.";
    if (broken || leftOut) return ""; // the page says it already
    if (single.error) return `Could not load this feed: ${single.error}.`;
    return single.fetched
      ? "This feed has no articles yet."
      : "This feed is being loaded. Try refreshing in a moment.";
  };

  return {
    title,
    page: {
      rows,
      more,
      scope: [
        unreadOnly,
        ...channels.map((channel) => `${channel.id}:${channel.hide_after_days}`),
      ].join(),
    },
    newest,
    hasUnread,
    hidden,
    showCounts,
    showHidden: list.showHidden,
    unreadOnly,
    emptyMessage: emptyMessage(),
    problem: broken
      ? {
          channelId: broken.id,
          reason: `${broken.error}`,
          lastWorked:
            broken.succeeded_at &&
            formatDistanceToNow(broken.succeeded_at, { addSuffix: true }),
        }
      : null,
    leftOut,
  };
};

// The articles come later, so that the page need not wait.
export const getListLayout = async (
  listId: string
): Promise<
  Result<
    { saved: Promise<SavedArticle[]> } | { list: Promise<ListDetails | null> },
    "unauthenticated" | "no-feeds"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  if (listId === "saved") return { data: { saved: getSaved(userId) } };
  if ((await getChannels(userId)).length === 0) return { error: "no-feeds" };
  return { data: { list: getList(userId, listId) } };
};
