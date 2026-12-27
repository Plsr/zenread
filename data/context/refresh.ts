import { LoadError } from "@/lib/feeds/LoadError";
import { parseFeed } from "@/lib/feeds/feed";
import { jitter, retryDelay } from "@/lib/feeds/schedule";
import {
  type ClaimedFeed,
  claimFeed,
  saveFailed,
  saveLoaded,
  saveUnchanged,
} from "@/data/repositories/feeds.repo";
import { fetchFeed } from "@/data/repositories/remoteFeeds.repo";

const WORKERS = 8; // fewer than the connections in the pool

const refreshFeed = async (feed: ClaimedFeed) => {
  let retryAfter;
  try {
    // A move needs the articles, not a 304.
    const response = await fetchFeed(feed.url, {
      etag: feed.move_due ? null : feed.etag,
      lastModified: feed.move_due ? null : feed.last_modified,
    });
    if (response.status === 304) {
      await saveUnchanged(feed.id, response.movedTo);
      return;
    }
    retryAfter = response.headers["retry-after"];
    await saveLoaded(feed, parseFeed(response), response.movedTo);
  } catch (error) {
    if (!(error instanceof LoadError)) {
      console.error("Failed to refresh feed", feed.id, error);
    }
    const errorCount = feed.error_count + 1;
    await saveFailed(feed.id, {
      error: error instanceof LoadError ? error.message : "Could not read this feed",
      errorCount,
      nextFetchIn: jitter(retryDelay(errorCount, retryAfter)),
    });
  }
};

const workers = new Set<Promise<void>>();

const work = async () => {
  for (let feed; (feed = await claimFeed()); ) {
    await refreshFeed(feed);
  }
};

// Fetches every due feed, a few at a time. Slow feeds hold up only their own
// worker, since a call while others are busy adds the missing workers.
export const refreshDue = async () => {
  while (workers.size < WORKERS) {
    const worker = work()
      .catch((error) => console.error("Refresh worker failed", error))
      .finally(() => workers.delete(worker));
    workers.add(worker);
  }
  await Promise.all(workers);
};

// Waits for due feeds, but not for the slowest servers. Returns whether all of
// them are done.
export const refreshDueBriefly = () =>
  Promise.race([
    refreshDue().then(() => true),
    new Promise<boolean>((resolve) => setTimeout(resolve, 10_000, false)),
  ]);
