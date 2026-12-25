import { cache } from "react";
import { getUserId } from "./auth";
import { pool } from "./db";
import { parseAddress } from "./discover";
import type { Feed } from "./feed";
import { LoadError } from "./fetchUrl";
import { hidden } from "./items";
import { getMuted } from "./mutes";
import type { Subscription } from "./opml";
import { storeFeed, transaction } from "./refresh";

type Channel = {
  id: number;
  url: string;
  name: string | null;
  fetched: boolean; // whether it ever loaded
  error: string | null;
  folder_id: number | null;
  hide_after_days: number | null;
  in_all: boolean;
  unread: number | null; // null if none, or if the user turned counts off
  broken: boolean; // failing for a while, see below
  succeeded_at: Date | null;
  left_out: string | null; // why new articles are missing, null if none are
};

// There is no Row Level Security: every query here must be scoped to user_id.
export const getChannels = cache(async () => {
  const userId = await getUserId();

  if (!userId) {
    return [];
  }

  // Without unread counts if the muted words take too long; the lists say why.
  const muted = await getMuted().catch((error) => {
    if (error instanceof LoadError) return null;
    throw error;
  });
  const res = await pool.query<Channel>(
    // The time matters too: pressing refresh during a short outage quickly
    // adds up failures.
    `SELECT channels.id, channels.url, name, succeeded_at IS NOT NULL AS fetched, error, unread,
       folder_id, hide_after_days, in_all, succeeded_at, left_out,
       error_count >= 3 AND coalesce(succeeded_at < now() - interval '3 hours', true) AS broken
     FROM channels JOIN feeds ON feeds.id = feed_id
       LEFT JOIN (
         SELECT items.feed_id, count(*)::int AS unread
         FROM channels JOIN items USING (feed_id)
           LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = $1
         WHERE channels.user_id = $1 AND read_at IS NULL AND $2::int[] IS NOT NULL AND NOT ${hidden("$2")}
           AND NOT EXISTS (SELECT 1 FROM user_settings WHERE user_id = $1 AND NOT show_counts)
         GROUP BY items.feed_id
       ) AS counts USING (feed_id)
     WHERE user_id = $1 ORDER BY channels.id`,
    [userId, muted]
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

export type Folder = { id: number; name: string; collapsed: boolean };

export const getFolders = cache(async () => {
  const res = await pool.query<Folder>(
    `SELECT id, name, collapsed FROM folders WHERE user_id = $1
     ORDER BY lower(name), id`,
    [await getUserId()]
  );
  return res.rows;
});

// Takes the feed out of its folder if folderId is null.
export const moveChannel = async (id: number, folderId: number | null) => {
  await pool.query(
    `UPDATE channels SET folder_id =
       (SELECT id FROM folders WHERE id = $3 AND user_id = $1)
     WHERE id = $2 AND user_id = $1`,
    [await getUserId(), id, folderId]
  );
};

export const setDisplay = async (
  id: number,
  inAll: boolean,
  hideAfterDays: number | null
) => {
  await pool.query(
    `UPDATE channels SET in_all = $3, hide_after_days = $4
     WHERE id = $2 AND user_id = $1`,
    [await getUserId(), id, inAll, hideAfterDays]
  );
};

// A folder that already has this name is used as it is.
export const moveToNewFolder = async (id: number, name: string) => {
  await pool.query(
    `WITH folder AS (
       INSERT INTO folders (user_id, name)
       SELECT user_id, $3 FROM channels WHERE id = $2 AND user_id = $1
       ON CONFLICT (user_id, name) DO UPDATE SET name = excluded.name
       RETURNING id
     )
     UPDATE channels SET folder_id = folder.id FROM folder
     WHERE channels.id = $2 AND user_id = $1`,
    [await getUserId(), id, name]
  );
};

// Returns false if another folder has this name.
export const renameFolder = async (id: number, name: string) => {
  try {
    await pool.query(
      "UPDATE folders SET name = $3 WHERE id = $2 AND user_id = $1",
      [await getUserId(), id, name]
    );
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return false;
    throw error;
  }
};

export const removeFolder = async (id: number) => {
  await pool.query("DELETE FROM folders WHERE id = $2 AND user_id = $1", [
    await getUserId(),
    id,
  ]);
};

export const setFolderCollapsed = async (id: number, collapsed: boolean) => {
  await pool.query(
    "UPDATE folders SET collapsed = $3 WHERE id = $2 AND user_id = $1",
    [await getUserId(), id, collapsed]
  );
};

export const getSettings = cache(async () => {
  const res = await pool.query<{
    showCounts: boolean;
    unreadOnly: boolean;
    shortcuts: boolean;
  }>(
    `SELECT show_counts AS "showCounts", unread_only AS "unreadOnly", shortcuts
     FROM user_settings WHERE user_id = $1`,
    [await getUserId()]
  );
  return res.rows[0] ?? { showCounts: true, unreadOnly: false, shortcuts: true };
});

const setSetting =
  (column: "show_counts" | "unread_only" | "shortcuts") => async (value: boolean) => {
    await pool.query(
      `INSERT INTO user_settings (user_id, ${column}) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET ${column} = excluded.${column}`,
      [await getUserId(), value]
    );
  };
export const setShowCounts = setSetting("show_counts");
export const setUnreadOnly = setSetting("unread_only");
export const setShortcuts = setSetting("shortcuts");

// More than anyone follows; keeps one file from occupying the database.
const MAX_IMPORT = 1_000;

// Row by row and without a transaction: a bad entry stops nothing, and parallel
// imports cannot deadlock on the feeds they share.
export const importChannels = async (subscriptions: Subscription[]) => {
  const userId = await getUserId();

  if (!userId) {
    throw new Error("Not signed in");
  }

  const known = new Set((await getChannels()).map(({ url }) => url));
  const result = { added: 0, skipped: 0, overLimit: 0, invalid: [] as string[] };
  let full = false;

  for (const { title, url: address, folder } of subscriptions) {
    const url = parseAddress(address);
    if (!url) {
      result.invalid.push(title || address || "Untitled");
      continue;
    }
    if (known.has(url.href)) {
      result.skipped++;
      continue;
    }
    full ||= result.added >= MAX_IMPORT;
    if (full) {
      result.overLimit++;
      continue;
    }

    try {
      const res = await pool.query(
        `WITH folder AS (
           INSERT INTO folders (user_id, name) SELECT $3, $4 WHERE $4 <> ''
           ON CONFLICT (user_id, name) DO UPDATE SET name = excluded.name
           RETURNING id
         )
         INSERT INTO channels (url, name, user_id, folder_id)
         VALUES ($1, $2, $3, (SELECT id FROM folder))
         ON CONFLICT (user_id, md5(url)) DO NOTHING`,
        // There is one level of folders here, so the outermost one counts.
        [
          url.href,
          title.slice(0, 200) || url.host,
          userId,
          folder[0]?.slice(0, 200).trim() ?? "",
        ]
      );
      known.add(url.href);
      if (res.rowCount) result.added++;
      else result.skipped++;
    } catch (error) {
      const code = String((error as { code?: string }).code);
      if (code === "ZR001") {
        // Raised by the database when the account has its maximum of feeds.
        full = true;
        result.overLimit++;
      } else if (code.startsWith("22")) {
        // "Data exception": this entry cannot be stored.
        result.invalid.push(title || address);
      } else {
        throw error;
      }
    }
  }
  return result;
};

// One statement, so all or nothing. Everything that references the user is
// deleted with it; the other tables only know the email address or the id.
export const deleteUser = async (id: string) => {
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query(
        `WITH gone AS (DELETE FROM "user" WHERE id = $1 RETURNING id, email),
           cooldown AS (DELETE FROM otp_cooldown USING gone WHERE otp_cooldown.email = gone.email),
           codes AS (DELETE FROM verification USING gone WHERE identifier = 'sign-in-otp-' || gone.email)
         DELETE FROM rate_limits USING gone
         WHERE key IN ('code:' || gone.email, 'add:' || gone.id, 'import:' || gone.id,
           'move:' || gone.id, 'more:' || gone.id, 'full:' || gone.id)`,
        [id]
      );
      return;
    } catch (error) {
      // Saving an article or moving a feed at the same time can deadlock with
      // this: they lock subscriptions or articles before the user.
      if ((error as { code?: string }).code !== "40P01" || attempt === 3) throw error;
      // Lets the other one finish, or this would lock the user first again.
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
};
