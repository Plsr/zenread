import type { Executor } from "./client";
import { hidden } from "./items";

type FollowedChannel = {
  id: number;
  url: string;
  name: string | null;
  fetched: boolean; // whether it ever loaded
  error: string | null;
  folder_id: number | null;
  hide_after_days: number | null;
  in_all: boolean;
  unread: number | null; // null if none, or if the user turned counts off
  broken: boolean; // failing for a while
  succeeded_at: Date | null;
  left_out: string | null; // why new articles are missing, null if none are
  icon_version: string | null; // null if it has no icon
};

// There is no Row Level Security: every query for a user must be scoped to
// user_id. Those that take a feed instead are for refreshing.
export const channels = (sql: Executor) => ({
  // Without unread counts if mutedIds is null.
  list: async (userId: string, mutedIds: number[] | null) => {
    const res = await sql.query<FollowedChannel>(
      // The time matters too: pressing refresh during a short outage quickly
      // adds up failures.
      `SELECT channels.id, channels.url, name, succeeded_at IS NOT NULL AS fetched, error, unread,
         folder_id, hide_after_days, in_all, succeeded_at, left_out, icon_version,
         error_count >= 3 AND coalesce(succeeded_at < now() - interval '3 hours', true) AS broken
       FROM channels JOIN feeds ON feeds.id = feed_id
         LEFT JOIN (
           SELECT items.feed_id, count(*)::int AS unread
           FROM channels JOIN items USING (feed_id)
             LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = $1
           WHERE channels.user_id = $1 AND read_at IS NULL AND $2::int[] IS NOT NULL
             AND NOT ${hidden("$2")}
             AND NOT EXISTS (SELECT 1 FROM user_settings WHERE user_id = $1 AND NOT show_counts)
           GROUP BY items.feed_id
         ) AS counts USING (feed_id)
       WHERE user_id = $1 ORDER BY channels.id`,
      [userId, mutedIds]
    );
    return res.rows;
  },

  // For phone apps, with the feed's own title where the user gave no name.
  listNamed: async (userId: string) => {
    const res = await sql.query<{
      id: number;
      url: string;
      name: string | null;
      folder: string | null;
    }>(
      `SELECT channels.id, channels.url, folders.name AS folder,
         coalesce(nullif(channels.name, ''), nullif(title, '')) AS name
       FROM channels JOIN feeds ON feeds.id = feed_id
         LEFT JOIN folders ON folders.id = folder_id
       WHERE channels.user_id = $1 ORDER BY channels.id`,
      [userId]
    );
    return res.rows;
  },

  // Returns the subscription, which may already exist.
  insert: async (userId: string, url: string, name: string) => {
    // The no-op update makes RETURNING include an existing row.
    const res = await sql.query<{ id: number; feed_id: number }>(
      `INSERT INTO channels (url, name, user_id) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, md5(url)) DO UPDATE SET url = excluded.url
       RETURNING id, feed_id`,
      [url, name, userId]
    );
    return res.rows[0];
  },

  // Puts it into the folder with this name, unless the name is empty. Returns
  // false if the user already follows it.
  insertNew: async (userId: string, url: string, name: string, folder: string) => {
    const res = await sql.query(
      `WITH folder AS (
         INSERT INTO folders (user_id, name) SELECT $3, $4 WHERE $4 <> ''
         ON CONFLICT (user_id, name) DO UPDATE SET name = excluded.name
         RETURNING id
       )
       INSERT INTO channels (url, name, user_id, folder_id)
       VALUES ($1, $2, $3, (SELECT id FROM folder))
       ON CONFLICT (user_id, md5(url)) DO NOTHING`,
      [url, name, userId, folder]
    );
    return Boolean(res.rowCount);
  },

  // Takes the feed out of its folder if folderId is null. Returns false, and
  // changes nothing, if the user has no such feed or folder.
  setFolder: async (userId: string, id: number, folderId: number | null) => {
    const res = await sql.query(
      `UPDATE channels SET folder_id = $3
       WHERE id = $2 AND user_id = $1 AND ($3::int IS NULL OR
         EXISTS (SELECT 1 FROM folders WHERE id = $3 AND user_id = $1))`,
      [userId, id, folderId]
    );
    return Boolean(res.rowCount);
  },

  setDisplay: async (
    userId: string,
    id: number,
    inAll: boolean,
    hideAfterDays: number | null
  ) => {
    await sql.query(
      `UPDATE channels SET in_all = $3, hide_after_days = $4
       WHERE id = $2 AND user_id = $1`,
      [userId, id, inAll, hideAfterDays]
    );
  },

  // A folder that already has this name is used as it is. Returns false, and
  // changes nothing, if the user has no such feed.
  moveToNewFolder: async (userId: string, id: number, name: string) => {
    const res = await sql.query(
      `WITH folder AS (
         INSERT INTO folders (user_id, name)
         SELECT user_id, $3 FROM channels WHERE id = $2 AND user_id = $1
         ON CONFLICT (user_id, name) DO UPDATE SET name = excluded.name
         RETURNING id
       )
       UPDATE channels SET folder_id = folder.id FROM folder
       WHERE channels.id = $2 AND user_id = $1`,
      [userId, id, name]
    );
    return Boolean(res.rowCount);
  },

  rename: async (userId: string, id: number, name: string) => {
    await sql.query(
      "UPDATE channels SET name = $1 WHERE id = $2 AND user_id = $3",
      [name, id, userId]
    );
  },

  remove: async (userId: string, id: number) => {
    await sql.query("DELETE FROM channels WHERE id = $1 AND user_id = $2", [
      id,
      userId,
    ]);
  },

  // Whether the user follows the feed of this article. Locks the subscription,
  // so that it cannot end before the transaction does.
  lockForItem: async (userId: string, itemId: number) => {
    const followed = await sql.query(
      `SELECT 1 FROM items JOIN channels USING (feed_id)
       WHERE items.id = $1 AND user_id = $2 FOR KEY SHARE OF channels`,
      [itemId, userId]
    );
    return Boolean(followed.rowCount);
  },

  // Transactions lock channels before feeds. Any that calls start after it
  // has written to feeds must call this first.
  lockTable: async () => {
    await sql.query("LOCK TABLE channels IN ROW EXCLUSIVE MODE");
  },

  // Marks all but the newest articles as read for new subscriptions.
  start: async (feedId: number) => {
    await sql.query("SELECT start_channels($1)", [feedId]);
  },

  setUrl: async (feedId: number, url: string) => {
    await sql.query("UPDATE channels SET url = $2 WHERE feed_id = $1", [feedId, url]);
  },

  // For users who follow both feeds: the new subscription gets the name of the
  // old one, unless they renamed it.
  copyNames: async (oldFeedId: number, newFeedId: number) => {
    await sql.query(
      `UPDATE channels AS kept SET name = old.name
       FROM channels AS old, feeds AS new_feed
       WHERE kept.feed_id = $2 AND old.feed_id = $1 AND kept.user_id = old.user_id
         AND new_feed.id = $2 AND kept.name = left(new_feed.title, 200)`,
      [oldFeedId, newFeedId]
    );
  },

  copyFolders: async (oldFeedId: number, newFeedId: number) => {
    await sql.query(
      `UPDATE channels AS kept SET folder_id = old.folder_id FROM channels AS old
       WHERE kept.feed_id = $2 AND old.feed_id = $1 AND kept.user_id = old.user_id
         AND kept.folder_id IS NULL`,
      [oldFeedId, newFeedId]
    );
  },

  // Ends subscriptions to the old feed of users who follow both.
  removeDuplicates: async (oldFeedId: number, newFeedId: number) => {
    await sql.query(
      `DELETE FROM channels AS old USING channels AS kept
       WHERE old.feed_id = $1 AND kept.feed_id = $2 AND kept.user_id = old.user_id`,
      [oldFeedId, newFeedId]
    );
  },

  moveToFeed: async (oldFeedId: number, newFeedId: number, url: string) => {
    await sql.query(
      "UPDATE channels SET feed_id = $2, url = $3, started = false WHERE feed_id = $1",
      [oldFeedId, newFeedId, url]
    );
  },
});
