import { getUserId } from "@/data/context/session";
import { parseAddress } from "@/lib/feeds/discover";
import { LoadError } from "@/lib/feeds/LoadError";
import { addChannel as saveChannel, listChannels } from "@/data/repositories/channels.repo";
import { getFeedTitle } from "@/data/repositories/feeds.repo";
import { loadIcons } from "@/data/repositories/icons.repo";
import { claim, HOUR } from "@/data/repositories/limits.repo";
import { loadFeed, loadFeedOrLinks } from "@/data/repositories/remoteFeeds.repo";
import type { FeedLink, Result } from "@/lib/types";

// Subscribes to a feed, or to the only one that a website advertises. Returns the
// subscription, or several feeds to choose from. If a feed does not load, the
// error is the reason, written for the user: there are many, some with a status.
export const addChannel = async (
  address: string
): Promise<
  Result<
    { channelId: number } | { choices: FeedLink[] },
    | "unauthenticated"
    | "invalid-address"
    | "no-feed"
    | "too-many-added"
    | "account-full"
    | "failed"
    | LoadError["message"]
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  let url = parseAddress(address)?.href;
  if (!url) return { error: "invalid-address" };

  // Opens the feed even if its server is down right now.
  const channels = await listChannels(userId, null);
  const subscribed = (url: string) => channels.find((c) => c.url === url)?.id;
  let channelId = subscribed(url);
  if (channelId !== undefined) return { data: { channelId } };

  if (!(await claim(`add:${userId}`, 60, HOUR))) {
    return { error: "too-many-added" };
  }

  let feed;
  let title = await getFeedTitle(url);
  let found = "";
  if (title === undefined) {
    try {
      const result = await loadFeedOrLinks(url);

      if ("feed" in result) {
        feed = result.feed;
        title = feed.title;
      } else if (result.links.length === 0) {
        return { error: "no-feed" };
      } else if (result.links.length > 1) {
        return { data: { choices: result.links } };
      } else {
        url = result.links[0].url;
        channelId = subscribed(url);
        if (channelId !== undefined) return { data: { channelId } };
        found = "Found this site’s feed, but could not load it. ";
        title = await getFeedTitle(url);
        if (title === undefined) {
          feed = await loadFeed(url);
          title = feed.title;
        }
      }
    } catch (error) {
      console.error("Failed to load feed", error);
      return {
        error:
          found +
          (error instanceof LoadError
            ? error.message
            : "Could not load a feed from this address"),
      };
    }
  }

  try {
    const name = title.slice(0, 200) || new URL(url).host;
    const saved = await saveChannel(userId, url, name, feed);
    if (saved === "full") return { error: "account-full" };
    void loadIcons(); // shows up with the next change of the page
    return { data: { channelId: saved } };
  } catch (error) {
    console.error("Failed to save feed", error);
    return { error: "failed" };
  }
};
