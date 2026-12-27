import { cache } from "react";
import { getUserId } from "./auth";
import { pool } from "./db";
import type { Feed } from "./feed";
import { storeFeed, transaction } from "./refresh";

type Channel = {
  id: number;
  url: string;
  name: string | null;
  fetched: boolean; // whether it ever loaded
  error: string | null;
  unread: number | null; // null if none, or if the user turned counts off
  broken: boolean; // failing for a while, see below
  succeeded_at: Date | null;
};

// There is no Row Level Security: every query here must be scoped to user_id.
export const getChannels = cache(async () => {
  const userId = await getUserId();

  if (!userId) {
    return [];
  }

  const res = await pool.query<Channel>(
    // The time matters too: pressing refresh during a short outage quickly
    // adds up failures.
    `SELECT channels.id, channels.url, name, succeeded_at IS NOT NULL AS fetched, error, unread,
       succeeded_at,
       error_count >= 3 AND coalesce(succeeded_at < now() - interval '3 hours', true) AS broken
     FROM channels JOIN feeds ON feeds.id = feed_id
       LEFT JOIN (
         SELECT items.feed_id, count(*)::int AS unread
         FROM channels JOIN items USING (feed_id)
           LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = $1
         WHERE channels.user_id = $1 AND read_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM user_settings WHERE user_id = $1 AND NOT show_counts)
         GROUP BY items.feed_id
       ) AS counts USING (feed_id)
     WHERE user_id = $1 ORDER BY channels.id`,
    [userId]
  );
  return res.rows;
});

// The title of a feed that someone already follows, if it loads fine.
export const getFeedTitle = async (url: string) => {
  const res = await pool.query<{ title: string }>(
    `SELECT title FROM feeds
     WHERE md5(url) = md5($1) AND succeeded_at IS NOT NULL AND error IS NULL`,
    [url]
  );
  return res.rows[0]?.title;
};

// Returns the id of the subscription, which may already exist. Pass the feed
// if it was just loaded, so that its articles show right away.
export const addChannel = async (url: string, name: string, feed?: Feed) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  return transaction(async (client) => {
    // The no-op update makes RETURNING include an existing row.
    const res = await client.query<{ id: number; feed_id: number }>(
      `INSERT INTO channels (url, name, user_id) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, md5(url)) DO UPDATE SET url = excluded.url
       RETURNING id, feed_id`,
      [url, name, userId]
    );
    const { id, feed_id } = res.rows[0];
    if (feed) await storeFeed(client, feed_id, feed);
    return id;
  });
};

// Makes all feeds of the user due, except those tried in the last 5 minutes.
export const markFeedsDue = async () => {
  await pool.query(
    `UPDATE feeds SET next_fetch_at = now()
     WHERE id IN (SELECT feed_id FROM channels WHERE user_id = $1)
       AND next_fetch_at > now()
       AND (fetched_at IS NULL OR fetched_at < now() - interval '5 minutes')`,
    [await getUserId()]
  );
};

// Makes one feed due. Returns false if it was tried within the last minute.
export const markFeedDue = async (channelId: number) => {
  const res = await pool.query(
    `UPDATE feeds SET next_fetch_at = now() FROM channels
     WHERE feeds.id = feed_id AND channels.id = $1 AND user_id = $2
       AND (fetched_at IS NULL OR fetched_at < now() - interval '1 minute')`,
    [channelId, await getUserId()]
  );
  return res.rowCount === 1;
};

export const renameChannel = async (id: number, name: string) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  await pool.query(
    "UPDATE channels SET name = $1 WHERE id = $2 AND user_id = $3",
    [name, id, userId]
  );
};

export const removeChannel = async (id: number) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  await pool.query("DELETE FROM channels WHERE id = $1 AND user_id = $2", [
    id,
    userId,
  ]);
};

export const getShowCounts = async () => {
  const res = await pool.query<{ show_counts: boolean }>(
    "SELECT show_counts FROM user_settings WHERE user_id = $1",
    [await getUserId()]
  );
  return res.rows[0]?.show_counts ?? true;
};

export const setShowCounts = async (show: boolean) => {
  await pool.query(
    `INSERT INTO user_settings (user_id, show_counts) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET show_counts = excluded.show_counts`,
    [await getUserId(), show]
  );
};
