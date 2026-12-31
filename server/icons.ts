import "server-only";
import { UserError } from "@/lib/errors";
import { decodeBody } from "@/lib/feeds/feed";
import { decodeDataUrl, findIcons, imageType } from "@/lib/feeds/icon";
import { oneAtATime } from "@/lib/once";
import { fetchUrl } from "@/lib/web/fetchUrl";
import { signedIn } from "./auth";
import { isDatabaseFull, sql } from "./db";

type ClaimedIcon = { id: number; site_url: string };

// Icons are far smaller, except for some that were never meant to be one.
const MAX_BYTES = 200_000;

const WORKERS = 4;

// Any status counts as a response, its body is empty then.
const tryFetch = (url: string, accept: string) =>
  fetchUrl(url, { accept }).catch((error: unknown) => {
    if (error instanceof UserError) return null;
    throw error;
  });

// Looks for the icon of a website. Null if there is none that works.
const fetchIcon = async (siteUrl: string) => {
  const page = await tryFetch(siteUrl, "text/html,*/*;q=0.8");
  for (const url of findIcons(page ? decodeBody(page) : "", page?.url ?? siteUrl)) {
    const body = /^data:/i.test(url)
      ? decodeDataUrl(url)
      : (await tryFetch(url, "image/*,*/*;q=0.8"))?.body;
    const type = body && body.length <= MAX_BYTES && imageType(body);
    if (type) return { body, type };
  }
  return null;
};

const loadIcon = async ({ id, site_url }: ClaimedIcon) => {
  const icon = await fetchIcon(site_url);
  if (!icon || (await isDatabaseFull(sql))) return; // the old one stays
  // Unless the feed has another site by now. Sites rarely change their icon.
  await sql`
    UPDATE feeds SET icon = ${icon.body}::bytea, icon_type = ${icon.type},
      icon_version = md5(${icon.body}::bytea), icon_fetch_at = now() + interval '90 days'
    WHERE id = ${id} AND site_url = ${site_url}`;
};

// Takes the next feed whose icon is due, so that no other process loads it too.
// Without an icon, it is due again a week later.
const claimIcon = async (): Promise<ClaimedIcon | undefined> => {
  const [feed] = await sql<ClaimedIcon>`
    UPDATE feeds SET icon_fetch_at = now() + interval '7 days'
    WHERE id = (
      SELECT id FROM feeds WHERE icon_fetch_at <= now() AND site_url IS NOT NULL
        AND EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
      ORDER BY icon_fetch_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING id, site_url`;
  return feed;
};

const work = async () => {
  for (let feed; (feed = await claimIcon()); ) {
    await loadIcon(feed).catch((error: unknown) => console.error("Failed to load an icon", error));
  }
};

// Fetches the icons that are due, a few at a time.
export const loadIcons = oneAtATime("Loading icons", () =>
  Promise.all(Array.from({ length: WORKERS }, work))
);

// The icon of a feed the user follows
export const getIcon = signedIn(async (
  userId: string,
  channelId: number
): Promise<{ body: Buffer; type: string } | undefined> => {
  const [icon] = await sql<{ body: Buffer; type: string }>`
    SELECT icon AS body, icon_type AS type FROM feeds JOIN channels ON feed_id = feeds.id
    WHERE channels.id = ${channelId} AND user_id = ${userId} AND icon IS NOT NULL`;
  return icon;
});
