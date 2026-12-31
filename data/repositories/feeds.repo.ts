import { type ClaimedFeed, type Db, db, transaction } from "@/lib/db";
import type { Feed, Item } from "@/lib/feeds/feed";
import { isSameAddress } from "@/lib/feeds/discover";
import { fitting, MAX_FEED_BYTES } from "@/lib/feeds/fitting";
import { itemGuids } from "@/lib/feeds/itemGuids";
import { htmlToText, MAX_LENGTH } from "@/lib/feeds/sanitize";
import { HOUR, jitter } from "@/lib/feeds/schedule";

export type { ClaimedFeed };

// The title of a feed that someone already follows, if it loads fine.
export const getFeedTitle = (url: string) => db.feeds.findTitle(url);

export const markFeedsDue = (userId: string) => db.feeds.markDueForUser(userId);

// Returns false if it was tried within the last minute.
export const markFeedDue = (userId: string, channelId: number) =>
  db.feeds.markDueForChannel(userId, channelId);

// Takes the next due feed, so that no other process loads it too.
export const claimFeed = () => db.feeds.claimDue();

// Saves the articles, as far as there is room, and marks the feed as fetched.
// Needs a transaction.
export const storeFeed = async (tx: Db, feedId: number, feed: Feed) => {
  // start needs it below.
  await tx.channels.lockTable();

  // Early, because it also locks the feed against a parallel store.
  await tx.feeds.setLoaded(feedId, {
    title: feed.title,
    etag: feed.etag,
    lastModified: feed.lastModified,
    nextFetchIn: jitter(HOUR),
    baseUrl: feed.url,
    siteUrl: feed.siteUrl,
  });

  // The first of equal ones wins; one statement cannot update a row twice.
  const guids = itemGuids(feed.items);
  const unique = new Map<string, Item>();
  feed.items.forEach((item, i) => {
    if (!unique.has(guids[i])) unique.set(guids[i], item);
  });
  const items = [...unique].map(([guid, item]) => ({
    guid,
    title: item.title,
    link: item.link,
    excerpt: htmlToText(item.summary).slice(0, 300),
    content: item.content.length > MAX_LENGTH ? null : item.content,
    date: item.date,
  }));

  const keys = items.map((item) => item.guid);

  await tx.items.renumber(feedId, items);
  await tx.items.markLeft(feedId, keys);

  const sizes = items.map(({ guid, title, link, excerpt, content }) =>
    [guid, title, link, excerpt, content ?? ""].reduce(
      (sum, text) => sum + Buffer.byteLength(text),
      0
    )
  );
  let size = sizes.reduce((sum, size) => sum + size, 0);
  const isFull = await tx.storage.isFull();
  let kept = items;
  if (isFull || size > MAX_FEED_BYTES) {
    const stored = await tx.items.sizes(feedId, keys);
    const fits = fitting(
      sizes,
      keys.map((guid) => stored.get(guid) ?? -1),
      isFull ? -1 : MAX_FEED_BYTES
    );
    kept = items.filter((_item, i) => fits[i]);
    // What is left out must not push older articles out of the way.
    size = keys.reduce(
      (sum, guid, i) => sum + (fits[i] ? sizes[i] : (stored.get(guid) ?? 0)),
      0
    );
  }
  const leftOut = kept.length < items.length;

  // The old version of these stays.
  const frozen = await tx.items.frozen(feedId, keys, sizes);
  kept = kept.filter((item) => !frozen.has(item.guid));

  await tx.items.makeRoom(feedId, MAX_FEED_BYTES - size);
  await tx.items.upsert(feedId, kept);
  await tx.items.removeOld(feedId);
  await tx.channels.start(feedId);

  await tx.feeds.setLeftOut(
    feedId,
    !leftOut
      ? null
      : isFull
        ? "zenread has run out of space"
        : "This feed is larger than the 5 MB zenread stores of it",
    kept.length === items.length
  );
};

// Follows a permanent redirect that has worked for a day: `feed` was loaded
// from `url` and has just been stored.
const moveFeed = async (
  tx: Db,
  { id, url: oldUrl }: ClaimedFeed,
  url: string,
  feed: Feed
) => {
  if (!(await tx.feeds.exists(url)) && isSameAddress(url, oldUrl)) {
    await tx.channels.setUrl(id, url);
    await tx.feeds.setUrl(id, url);
    return;
  }

  // Another address, or a feed we know: only subscriptions and states go over. The
  // old articles must not, or any feed could plant articles in another one by
  // redirecting to it. Saved ones stay behind on the old feed, which is kept.
  const newId = await tx.feeds.findOrCreate(url);
  await storeFeed(tx, newId, feed);

  // Who follows both keeps the subscription to the new address, under the name
  // they had for the old one unless they renamed the new one.
  await tx.channels.copyNames(id, newId);
  await tx.channels.copyFolders(id, newId);
  await tx.mutes.move(id, newId);
  await tx.channels.removeDuplicates(id, newId);

  const pairs = await tx.items.match(id, newId);
  await tx.itemStates.copy(id, pairs);
  await tx.highlights.move(pairs);
  await tx.items.remove(pairs.map((pair) => pair.old_id));

  // As for a new subscription, all but the newest of the others count as read.
  await tx.channels.moveToFeed(id, newId, url);
  await tx.channels.start(newId);

  // Whoever subscribes to the old address later waits for a day again.
  await tx.feeds.setMovedTo(id, null);
};

// `movedTo` is where permanent redirects led this time.
export const saveLoaded = (claimed: ClaimedFeed, feed: Feed, movedTo: string | null) =>
  transaction(async (tx) => {
    await storeFeed(tx, claimed.id, feed);
    await tx.feeds.setMovedTo(claimed.id, movedTo);
    if (
      claimed.move_due &&
      claimed.moved_to &&
      claimed.moved_to === movedTo &&
      !(await tx.storage.isFull()) // else the new feed would stay empty
    ) {
      await moveFeed(tx, claimed, claimed.moved_to, feed);
    }
  });

export const saveUnchanged = async (feedId: number, movedTo: string | null) => {
  await db.feeds.setUnchanged(feedId, jitter(HOUR));
  // For subscriptions made while the feed was failing.
  await db.channels.start(feedId);
  await db.feeds.setMovedTo(feedId, movedTo);
};

export const saveFailed = (
  feedId: number,
  failure: { error: string; errorCount: number; nextFetchIn: number }
) => db.feeds.setFailed(feedId, failure);

// Drops feeds that nobody follows, unless someone saved an article.
export const removeUnusedFeeds = () =>
  transaction(async (tx) => {
    // Checked again once locked: someone may have just saved an article.
    await tx.feeds.removeUnused(await tx.feeds.lockUnused());
  });
