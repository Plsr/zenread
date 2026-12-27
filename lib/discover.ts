import { Parser } from "htmlparser2";
import { decodeBody, type Feed, parseFeed } from "./feed.ts";
import { fetchUrl, LoadError } from "./fetchUrl.ts";

export type FeedLink = { url: string; title: string };

const FEED_TYPE = /^\s*application\/(rss|atom|rdf)\+xml\s*(;|$)/i;

// Plenty for any real page; keeps a hostile one from flooding the form.
const MAX_LINKS = 50;

// The parser slows down quadratically with depth. Links are never this deep.
const MAX_DEPTH = 500;

// Parsing blocks the server. Links are usually in <head>, but on YouTube they
// come after about 880,000 characters.
const MAX_SEARCHED = 2_000_000;

// A feed that is too complex to load must not pass for a page.
const isFeed = (text: string) =>
  /^(rss|feed|rdf:RDF)$/.test(text.match(/<([a-z][\w:]*)/i)?.[1] ?? "");

const isHttp = (url: URL | null): url is URL =>
  url !== null && /^https?:$/.test(url.protocol);

// What people type or paste: "example.com" means https://example.com.
export const parseAddress = (input: string) => {
  const address = input.trim();
  const url = URL.parse(
    /^[a-z][a-z\d+.-]*:\/\//i.test(address) ? address : `https://${address}`
  );
  // A user name means an email address or a login, neither of which can load.
  if (!isHttp(url) || url.username || url.password) return null;
  url.hash = ""; // servers never see it, so it is the same feed
  return url;
};

// The feeds a page advertises: <link rel="alternate" type="application/rss+xml">.
// Not only in <head>, since some sites put these outside it.
export const findFeedLinks = (html: string, pageUrl: string): FeedLink[] => {
  let base: string | undefined;
  const links: { href: string; title: string }[] = [];
  let depth = 0;

  const parser = new Parser({
    onopentag(name, { href, rel, type, title }) {
      if (++depth > MAX_DEPTH) parser.pause(); // ends here
      if (!href) return;
      if (name === "base") base ??= href;
      if (
        name === "link" &&
        links.length < MAX_LINKS &&
        /(^|\s)alternate(\s|$)/i.test(rel ?? "") &&
        FEED_TYPE.test(type ?? "")
      ) {
        links.push({ href, title: title?.trim() ?? "" });
      }
    },
    onclosetag() {
      depth--;
    },
  });
  parser.end(html.slice(0, MAX_SEARCHED));

  // Resolved last: <base> also applies to links that come before it.
  const baseUrl = base ? URL.parse(base, pageUrl) : null;
  const found = new Map<string, FeedLink>();
  for (const { href, title } of links) {
    const url = URL.parse(href.trim(), isHttp(baseUrl) ? baseUrl.href : pageUrl);
    if (!isHttp(url)) continue;
    url.hash = "";
    if (!found.has(url.href)) {
      found.set(url.href, { url: url.href, title: title || url.href });
    }
  }
  return [...found.values()];
};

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
