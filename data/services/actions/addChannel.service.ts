import { getUserId } from "@/data/context/session";
import { parseAddress } from "@/lib/feeds/discover";
import { LoadError } from "@/lib/feeds/LoadError";
import { addChannel as saveChannel, listChannels } from "@/data/repositories/channels.repo";
import { getFeedTitle } from "@/data/repositories/feeds.repo";
import { loadFeed, loadFeedOrLinks } from "@/data/repositories/remoteFeeds.repo";
import type { FeedLink } from "@/lib/types";

type Result =
  | { status: "added"; channelId: number }
  | { status: "choose"; feeds: FeedLink[] }
  | { status: "error"; message: string };

// Subscribes to a feed, or to the only one that a website advertises.
export const addChannel = async (address: string): Promise<Result> => {
  const fail = (message: string): Result => ({ status: "error", message });
  const added = (channelId: number): Result => ({ status: "added", channelId });

  const userId = await getUserId();
  if (!userId) {
    return fail("Please sign in first");
  }

  let url = parseAddress(address)?.href;
  if (!url) {
    return fail("Enter a web address, such as example.com");
  }

  // Opens the feed even if its server is down right now.
  const channels = await listChannels(userId);
  const subscribed = (url: string) => channels.find((c) => c.url === url)?.id;
  let channelId = subscribed(url);
  if (channelId !== undefined) return added(channelId);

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
        return fail(
          "No feed found at this address. If you know the feed’s own address, paste that instead."
        );
      } else if (result.links.length > 1) {
        return { status: "choose", feeds: result.links };
      } else {
        url = result.links[0].url;
        channelId = subscribed(url);
        if (channelId !== undefined) return added(channelId);
        found = "Found this site’s feed, but could not load it. ";
        title = await getFeedTitle(url);
        if (title === undefined) {
          feed = await loadFeed(url);
          title = feed.title;
        }
      }
    } catch (error) {
      console.error("Failed to load feed", error);
      return fail(
        found +
          (error instanceof LoadError
            ? error.message
            : "Could not load a feed from this address")
      );
    }
  }

  try {
    const name = title.slice(0, 200) || new URL(url).host;
    return added(await saveChannel(userId, url, name, feed));
  } catch (error) {
    console.error("Failed to save feed", error);
    return fail("Could not save the feed");
  }
};
