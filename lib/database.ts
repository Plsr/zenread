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
};

// There is no Row Level Security: every query here must be scoped to user_id.
export const getChannels = cache(async () => {
  const userId = await getUserId();

  if (!userId) {
    return [];
  }

  const res = await pool.query<Channel>(
    `SELECT channels.id, channels.url, name, succeeded_at IS NOT NULL AS fetched, error
     FROM channels JOIN feeds ON feeds.id = feed_id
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
