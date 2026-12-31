import { type ClaimedIcon, db } from "@/lib/db";
import { decodeBody } from "@/lib/feeds/feed";
import { decodeDataUrl, findIcons, imageType } from "@/lib/feeds/icon";
import { LoadError } from "@/lib/feeds/LoadError";
import { fetchUrl } from "@/lib/web/fetchUrl";

// Icons are far smaller, except for some that were never meant to be one.
const MAX_BYTES = 200_000;

// Takes the next feed whose icon is due, so that no other process loads it too.
export const claimIcon = () => db.feeds.claimIconDue();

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
export const fetchIcon = async (siteUrl: string) => {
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

export const saveIcon = async (
  claimed: ClaimedIcon,
  icon: { body: Buffer; type: string }
) => {
  if (await db.storage.isFull()) return;
  await db.feeds.setIcon(claimed, icon);
};

// The icon of a feed the user follows
export const getIcon = (userId: string, channelId: number) =>
  db.feeds.findIcon(userId, channelId);
