import { type FeedLink, findFeedLinks, isFeed } from "../../lib/feeds/discover.ts";
import { decodeBody, type Feed, parseFeed } from "../../lib/feeds/feed.ts";
import { LoadError } from "../../lib/feeds/LoadError.ts";
import { fetchUrl } from "../../lib/web/fetchUrl.ts";

// Throws a LoadError if there is no response. Any status counts as one.
export const fetchFeed = (
  url: string,
  known: { etag: string | null; lastModified: string | null }
) =>
  fetchUrl(url, {
    ...(known.etag && { "if-none-match": known.etag }),
    ...(known.lastModified && { "if-modified-since": known.lastModified }),
  });

export const loadFeed = async (url: string) => parseFeed(await fetchUrl(url));

// The feed at this address or, if it is a web page, the feeds that page lists.
export const loadFeedOrLinks = async (
  url: string
): Promise<{ feed: Feed } | { links: FeedLink[] }> => {
  const response = await fetchUrl(url);

  try {
    return { feed: parseFeed(response) };
  } catch (error) {
    const isPage = response.status >= 200 && response.status < 300;
    if (!isPage || !(error instanceof LoadError)) throw error;
    const text = decodeBody(response);
    if (isFeed(text)) throw error;
    return { links: findFeedLinks(text, response.url) };
  }
};
