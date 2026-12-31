import { type ClaimedIcon, db } from "@/lib/db";
import { decodeBody } from "@/lib/feeds/feed";
import { decodeDataUrl, findIcons, imageType } from "@/lib/feeds/icon";
import { LoadError } from "@/lib/feeds/LoadError";
import { fetchUrl } from "@/lib/web/fetchUrl";

// Icons are far smaller, except for some that were never meant to be one.
const MAX_BYTES = 200_000;

const WORKERS = 4;

// Any status counts as a response, its body is empty then.
const tryFetch = async (url: string, accept: string) => {
  try {
    return await fetchUrl(url, { accept });
  } catch (error) {
    if (error instanceof LoadError) return null;
    throw error;
  }
};

// Looks for the icon of a website. Null if there is none that works.
const fetchIcon = async (siteUrl: string) => {
  const page = await tryFetch(siteUrl, "text/html,*/*;q=0.8");
  const urls = findIcons(page ? decodeBody(page) : "", page?.url ?? siteUrl);

  for (const url of urls) {
    const body = /^data:/i.test(url)
      ? decodeDataUrl(url)
      : (await tryFetch(url, "image/*,*/*;q=0.8"))?.body;
    const type = body && body.length <= MAX_BYTES && imageType(body);
    if (type) return { body, type };
  }
  return null;
};

const loadIcon = async (claimed: ClaimedIcon) => {
  const icon = await fetchIcon(claimed.site_url);
  // Otherwise the old one stays.
  if (icon && !(await db.storage.isFull())) await db.feeds.setIcon(claimed, icon);
};

const work = async () => {
  // Claiming a feed keeps other processes from loading its icon too.
  for (let feed; (feed = await db.feeds.claimIconDue()); ) {
    try {
      await loadIcon(feed);
    } catch (error) {
      console.error("Failed to load icon", feed.id, error);
    }
  }
};

// Fetches the icons that are due, a few at a time. What becomes due while this
// runs is found now or by the next run, a minute later. Never throws.
let running = false;
export const loadIcons = async () => {
  if (running) return;
  running = true;
  try {
    await Promise.all(Array.from({ length: WORKERS }, work));
  } catch (error) {
    console.error("Icon worker failed", error);
  } finally {
    running = false;
  }
};

// The icon of a feed the user follows
export const getIcon = (userId: string, channelId: number) =>
  db.feeds.findIcon(userId, channelId);
