import { formatDistanceToNow } from "date-fns";
import { getChannels, getFolders, getSettings } from "@/lib/database";
import { getItems, getNewest } from "@/lib/items";
import { LoadError } from "@/lib/fetchUrl";
import { getMuted, getMutes } from "@/lib/mutes";
import { parseList } from "@/lib/list";
import { feedName } from "./feed";
import { itemRows } from "./itemRows";
import { ItemsList } from "./ItemsList";
import { RetryFeed } from "./RetryFeed";

export const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);

// The name of the list, or undefined if the user has no such list.
export const listTitle = async (listKey: string) => {
  if (listKey === "saved") return "Saved";
  const list = parseList(listKey);
  if (!list) return;
  if (list.channelId !== null) {
    const channel = (await getChannels()).find(({ id }) => id === list.channelId);
    return channel && feedName(channel);
  }
  if (list.folderId !== null) {
    return (await getFolders()).find(({ id }) => id === list.folderId)?.name;
  }
  return "All";
};

export const RssItemsList = async ({ listKey }: { listKey: string }) => {
  const list = parseList(listKey);
  const title = await listTitle(listKey);

  if (!list || title === undefined) {
    return <Message>Feed not found.</Message>;
  }

  try {
    await getMuted();
  } catch (error) {
    if (!(error instanceof LoadError)) throw error;
    return <Message>{error.message}.</Message>;
  }

  const [all, { unreadOnly }, mutes] = await Promise.all([
    getChannels(),
    getSettings(),
    getMutes(),
  ]);
  const channels = all.filter(
    ({ id, folder_id, in_all }) =>
      (in_all || list.channelId !== null || list.folderId !== null) &&
      (list.channelId === null || id === list.channelId) &&
      (list.folderId === null || folder_id === list.folderId)
  );
  // Before the articles: what arrives in between must not count as seen.
  const { newest, hasUnread, old, muted } = await getNewest(list, unreadOnly);
  const { items, more } = await getItems(list, unreadOnly);

  // In a combined list, the sidebar marks the feeds with a problem.
  const single = list.channelId === null ? undefined : channels[0];
  const broken = single?.broken ? single : undefined;
  const leftOut = broken ? null : single?.left_out;

  const empty = () => {
    if (newest.length > 0) {
      return unreadOnly ? "No unread articles." : "All articles are hidden.";
    }
    if (channels.length === 0 && list.folderId === null) {
      return "All your feeds are left out of this list. Choose “Show and hide” in the options of a feed.";
    }
    if (channels.length === 0) {
      return "No feeds in this folder. Choose “Move to folder” in the options of a feed.";
    }
    if (list.channelId === null) return "No articles yet.";
    if (broken || leftOut) return ""; // the notice says it
    const [{ error, fetched }] = channels;
    return error
      ? `Could not load this feed: ${error}.`
      : fetched
        ? "This feed has no articles yet."
        : "This feed is being loaded. Try refreshing in a moment.";
  };

  return (
    <ItemsList
      list={listKey}
      title={title}
      page={{
        rows: itemRows(items, list, all),
        more,
        scope: [
          unreadOnly,
          mutes.map(({ id }) => id).join("."),
          ...channels.map((channel) => `${channel.id}:${channel.hide_after_days}`),
        ].join(),
      }}
      newest={newest}
      hasUnread={hasUnread}
      old={old}
      muted={muted}
      showHidden={list.showHidden}
      unreadOnly={unreadOnly}
      empty={empty()}
      notice={
        broken ? (
          <div className="border-b bg-muted px-4 py-3 text-sm wrap-anywhere">
            <p className="font-medium">This feed is not updating</p>
            <p className="mb-2 text-muted-foreground">
              {broken.error}.{" "}
              {broken.succeeded_at
                ? `It last worked ${formatDistanceToNow(broken.succeeded_at, { addSuffix: true })}.`
                : "It has never worked."}
            </p>
            <RetryFeed channelId={broken.id} />
          </div>
        ) : (
          leftOut && (
            <div className="border-b bg-muted px-4 py-3 text-sm">
              <p className="font-medium">Some new articles are missing</p>
              <p className="text-muted-foreground">{leftOut}.</p>
            </div>
          )
        )
      }
    />
  );
};
