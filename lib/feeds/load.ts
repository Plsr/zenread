import { UserError } from "../errors.ts";
import { fetchUrl } from "../web/fetchUrl.ts";
import { type FeedLink, findFeedLinks, isFeed } from "./discover.ts";
import { decodeBody, type Feed, parseFeed } from "./feed.ts";

export type Found = { kind: "feed"; feed: Feed } | { kind: "links"; links: FeedLink[] };

// The feed at this address or, if it is a web page, the feeds that page lists.
export const loadFeedOrLinks = async (url: string): Promise<Found> => {
  const response = await fetchUrl(url);
  try {
    return { kind: "feed", feed: parseFeed(response) };
  } catch (error) {
    const isPage = response.status >= 200 && response.status < 300;
    if (!isPage || !(error instanceof UserError)) throw error;
    const text = decodeBody(response);
    if (isFeed(text)) throw error;
    return { kind: "links", links: findFeedLinks(text, response.url) };
  }
};
