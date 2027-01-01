import "server-only";
import { formatDistanceToNow } from "date-fns";
import { createHash } from "node:crypto";
import { cache } from "react";
import { BusyError, UserError } from "@/lib/errors";
import { type FeedLink, parseAddress } from "@/lib/feeds/discover";
import { feedName } from "@/lib/feeds/display";
import { loadFeedOrLinks } from "@/lib/feeds/load";
import { parseOpml, toOpml } from "@/lib/feeds/opml";
import type { FeedProblem, ImportResult, Sidebar, SidebarFeed } from "@/lib/types";
import { hidden, NAME } from "./access";
import { getSettings } from "./account";
import { requireUser, signedIn } from "./auth";
import { claim, codeOf, DAY, fragment, HOUR, sql, transaction, when, only } from "./db";
import { refreshDue, refreshDueBriefly, storeFeed } from "./feeds";
import { loadIcons } from "./icons";
import { getMutedIds, getMutes } from "./mutes";

export type Channel = {
  id: number;
  url: string;
  name: string;
  error: string | null;
  folder_id: number | null;
  hide_after_days: number | null;
  in_all: boolean;
  unread: number; // 0 if the user turned counts off
  broken: boolean; // failing for a while
  succeeded_at: Date | null;
  left_out: string | null; // why new articles are missing, null if none are
  icon_version: string | null; // null if it has no icon
};

// Without unread counts if the ids of the articles with a muted word are null.
const listChannels = async (userId: string, mutedIds: number[] | null) => {
  const channels = await sql<Channel>`
    SELECT channels.id, channels.url, ${NAME} AS name, error, coalesce(unread, 0) AS unread,
      folder_id, hide_after_days, in_all, succeeded_at, left_out, icon_version,
      -- The time matters too: pressing refresh during a short outage quickly adds up failures.
      error_count >= 3 AND coalesce(succeeded_at < now() - interval '3 hours', true) AS broken
    FROM channels JOIN feeds ON feeds.id = feed_id
      LEFT JOIN (
        SELECT items.feed_id, count(*)::int AS unread
        FROM channels JOIN items USING (feed_id)
          LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
        WHERE channels.user_id = ${userId} AND read_at IS NULL AND NOT ${hidden(mutedIds ?? [])}
          ${when(mutedIds === null, fragment`AND false`)}
          AND NOT EXISTS (SELECT 1 FROM user_settings WHERE user_id = ${userId} AND NOT show_counts)
        GROUP BY items.feed_id
      ) AS counts USING (feed_id)
    WHERE user_id = ${userId} ORDER BY channels.id`;
  return channels.map((channel) => ({ ...channel, name: feedName(channel) }));
};

export const getChannels = cache(async (userId: string) =>
  listChannels(
    userId,
    await getMutedIds(userId).catch((error: unknown) => {
      if (error instanceof BusyError) return null; // the lists say why
      throw error;
    })
  )
);

export const getMyChannels = signedIn(getChannels);

export const getFolders = cache((userId: string) =>
  sql<{ id: number; name: string; collapsed: boolean }>`
    SELECT id, name, collapsed FROM folders WHERE user_id = ${userId} ORDER BY lower(name), id`
);

export const problemOf = (channel?: Channel): FeedProblem | null => {
  if (channel?.broken) {
    const { id, error, succeeded_at } = channel;
    return {
      kind: "failing",
      channelId: id,
      reason: `${error}`,
      lastWorked: succeeded_at && formatDistanceToNow(succeeded_at, { addSuffix: true }),
    };
  }
  return channel?.left_out ? { kind: "incomplete", reason: channel.left_out } : null;
};

const WARNINGS = { failing: "not updating", incomplete: "new articles are missing" };

const totalUnread = (feeds: { unread: number }[]) =>
  feeds.reduce((sum, { unread }) => sum + unread, 0);

export const getSidebar = async (): Promise<Sidebar> => {
  const user = await requireUser();
  const [channels, folders, { showCounts, shortcuts, unreadOnly }, mutes] = await Promise.all([
    getChannels(user.id),
    getFolders(user.id),
    getSettings(user.id),
    getMutes(user.id),
  ]);
  const feedsIn = (folderId: number | null) =>
    channels
      .filter((channel) => channel.folder_id === folderId)
      .map((channel): SidebarFeed => {
        const { id, name, unread, icon_version: version } = channel;
        const problem = problemOf(channel);
        return {
          id,
          name,
          unread,
          icon: version ? `/feed-icon/${id}?v=${version}` : "",
          warning: problem ? WARNINGS[problem.kind] : "",
          inAll: channel.in_all,
          hideAfterDays: channel.hide_after_days,
        };
      });
  const inLists = [
    user.id,
    unreadOnly,
    showCounts,
    mutes.map(({ id }) => id),
    folders.map(({ id, name }) => [id, name]),
    channels.map((c) => [c.id, c.name, c.folder_id, c.in_all, c.hide_after_days]),
  ];

  return {
    hasFeeds: channels.length > 0,
    unread: totalUnread(channels.filter((channel) => channel.in_all)),
    folders: folders.map((folder) => {
      const feeds = feedsIn(folder.id);
      // It may be collapsed.
      const warning = feeds.some((feed) => feed.warning) ? "has a feed with a problem" : "";
      return { ...folder, feeds, warning, unread: totalUnread(feeds) };
    }),
    feeds: feedsIn(null),
    listsVersion: createHash("sha256").update(JSON.stringify(inLists)).digest("base64"),
    account: { email: user.email, isAdmin: user.role === "admin", showCounts, shortcuts },
  };
};

const ACCOUNT_FULL = "ZR001"; // raised by a trigger, see schema.sql

type LookUp =
  | { kind: "subscribed"; channelId: number }
  | { kind: "known"; title: string } // someone else follows it, and it loads fine
  | Awaited<ReturnType<typeof loadFeedOrLinks>>;

const lookUp = async (userId: string, url: string): Promise<LookUp> => {
  const [known] = await sql<{ id: number | null; title: string; works: boolean }>`
    SELECT channels.id, title, succeeded_at IS NOT NULL AND error IS NULL AS works
    FROM feeds LEFT JOIN channels ON feed_id = feeds.id AND user_id = ${userId}
    WHERE md5(feeds.url) = md5(${url})`;
  // Opens the feed even if its server is down right now.
  if (known?.id) return { kind: "subscribed", channelId: known.id };
  return known?.works ? { kind: "known", title: known.title } : loadFeedOrLinks(url);
};

// Subscribes to a feed, or to the only one that a website advertises. Returns the
// subscription, or several feeds to choose from.
export const addChannel = signedIn(async (
  userId: string,
  address: string
): Promise<{ kind: "added"; channelId: number } | { kind: "choices"; feeds: FeedLink[] }> => {
  let url = parseAddress(address)?.href;
  if (!url) throw new UserError("Enter a web address, such as example.com");
  if (!(await claim(`add:${userId}`, 60, HOUR))) {
    throw new UserError("You are adding feeds very fast. Try again in an hour");
  }

  let found = await lookUp(userId, url);
  if (found.kind === "links") {
    const [first, ...others] = found.links;
    if (!first) {
      throw new UserError(
        "No feed found at this address. If you know the feed’s own address, paste that instead."
      );
    }
    if (others.length > 0) return { kind: "choices", feeds: found.links };
    url = first.url;
    const failed = "Found this site’s feed, but could not load it. ";
    found = await lookUp(userId, url).catch((error: unknown) => {
      throw error instanceof UserError ? new UserError(failed + error.message) : error;
    });
    if (found.kind === "links") {
      throw new UserError(`${failed}This URL is not an RSS or Atom feed`);
    }
  }
  if (found.kind === "subscribed") return { kind: "added", channelId: found.channelId };

  const feed = found.kind === "feed" ? found.feed : undefined;
  const title = found.kind === "feed" ? found.feed.title : found.title;
  const name = title.slice(0, 200) || new URL(url).host;
  try {
    const channelId = await transaction(async (sql) => {
      // The no-op update makes RETURNING include an existing row.
      const channel = only(
        await sql<{ id: number; feed_id: number }>`
          INSERT INTO channels (url, name, user_id) VALUES (${url}, ${name}, ${userId})
          ON CONFLICT (user_id, md5(url)) DO UPDATE SET url = excluded.url
          RETURNING id, feed_id`
      );
      if (feed) await storeFeed(sql, channel.feed_id, feed);
      return channel.id;
    });
    void loadIcons(); // shows up with the next change of the page
    return { kind: "added", channelId };
  } catch (error) {
    throw codeOf(error) === ACCOUNT_FULL
      ? new UserError("You have reached the limit of 200 feeds")
      : error;
  }
});

// Subscribes without loading the feed. A folder is created if there is a name.
const importChannel = async (
  userId: string,
  { url, name, folder }: { url: string; name: string; folder: string }
): Promise<"added" | "skipped" | "full" | "invalid"> => {
  try {
    const added = await sql`
      WITH folder AS (
        INSERT INTO folders (user_id, name) SELECT ${userId}, ${folder}::text WHERE ${folder}::text <> ''
        ON CONFLICT (user_id, name) DO UPDATE SET name = excluded.name
        RETURNING id
      )
      INSERT INTO channels (url, name, user_id, folder_id)
      VALUES (${url}, ${name}, ${userId}, (SELECT id FROM folder))
      ON CONFLICT (user_id, md5(url)) DO NOTHING
      RETURNING 1`;
    return added.length > 0 ? "added" : "skipped";
  } catch (error) {
    if (codeOf(error) === ACCOUNT_FULL) return "full";
    if (codeOf(error).startsWith("22")) return "invalid"; // the values cannot be stored
    throw error;
  }
};

// More than anyone follows; keeps one file from occupying the database.
const MAX_IMPORT = 1_000;

// Row by row and without a transaction: a bad entry stops nothing, and parallel
// imports cannot deadlock on the feeds they share.
export const importOpml = signedIn(async (userId: string, file: Buffer): Promise<ImportResult> => {
  const subscriptions = parseOpml(file);
  // Otherwise importing and removing lists would make the server load feeds
  // without end.
  if (!(await claim(`import:${userId}`, 10, DAY))) {
    throw new UserError("You have imported 10 files today. Try again tomorrow");
  }

  // First, so that these do not create folders
  const known = new Set((await listChannels(userId, null)).map(({ url }) => url));
  const result = { added: 0, skipped: 0, full: 0, invalid: new Array<string>() };
  for (const { title, url: address, folder } of subscriptions) {
    const url = parseAddress(address);
    const isFull = result.full > 0 || result.added >= MAX_IMPORT;
    const outcome = !url
      ? "invalid"
      : known.has(url.href)
        ? "skipped"
        : isFull
          ? "full"
          : await importChannel(userId, {
              url: url.href,
              name: title.slice(0, 200) || url.host,
              // There is one level of folders here, so the outermost one counts.
              folder: folder[0]?.slice(0, 200).trim() ?? "",
            });
    if (outcome === "invalid") result.invalid.push(title || address || "Untitled");
    else result[outcome]++;
    if (url && outcome === "added") known.add(url.href);
  }

  void refreshDue(); // the articles arrive in the background
  return result;
});

// The content of the file
export const exportOpml = signedIn(async (userId: string) => {
  const [channels, folders] = await Promise.all([getChannels(userId), getFolders(userId)]);
  return toOpml(
    [...folders, { id: null, name: undefined }].flatMap((folder) =>
      channels
        .filter((channel) => channel.folder_id === folder.id)
        .map(({ name, url }) => ({ name, url, folder: folder.name }))
    )
  );
});

export const refreshAll = signedIn(async (userId: string) => {
  await sql`
    UPDATE feeds SET next_fetch_at = now()
    WHERE id IN (SELECT feed_id FROM channels WHERE user_id = ${userId})
      AND next_fetch_at > now()
      AND (fetched_at IS NULL OR fetched_at < now() - interval '5 minutes')`;
  await refreshDueBriefly();
});

export const retryFeed = signedIn(async (userId: string, channelId: number) => {
  const due = await sql`
    UPDATE feeds SET next_fetch_at = now() FROM channels
    WHERE feeds.id = feed_id AND channels.id = ${channelId} AND user_id = ${userId}
      AND (fetched_at IS NULL OR fetched_at < now() - interval '1 minute')
    RETURNING 1`;
  if (due.length === 0) throw new UserError("Tried less than a minute ago. Please wait a moment.");

  const isDone = await refreshDueBriefly();
  const channel = (await listChannels(userId, null)).find(({ id }) => id === channelId);
  if (channel?.broken) {
    throw new UserError(
      isDone
        ? "Tried just now, still not working."
        : "This takes longer than usual. Reload the page in a minute."
    );
  }
});

const checkName = (name: string) => {
  if (!name) throw new UserError("Enter a name");
  if (name.length > 200) throw new UserError("Use at most 200 characters");
};

export const renameChannel = signedIn(async (userId: string, id: number, name: string) => {
  checkName(name);
  await sql`UPDATE channels SET name = ${name} WHERE id = ${id} AND user_id = ${userId}`;
});

export const removeChannel = signedIn((userId: string, id: number) =>
  sql`DELETE FROM channels WHERE id = ${id} AND user_id = ${userId}`
);

// days is what the user typed, empty for never.
export const setDisplay = signedIn(async (
  userId: string,
  id: number,
  { inAll, days }: { inAll: boolean; days: string }
) => {
  if (days && !/^(?!0+$)\d{1,4}$/.test(days)) {
    throw new UserError("Enter a number of days from 1 to 9999, or leave it empty");
  }
  await sql`
    UPDATE channels SET in_all = ${inAll}, hide_after_days = ${Number(days) || null}
    WHERE id = ${id} AND user_id = ${userId}`;
});

export type Target = { kind: "none" } | { kind: "folder"; id: number } | { kind: "new"; name: string };

export const moveChannel = signedIn(async (userId: string, id: number, to: Target) => {
  if (to.kind === "new") checkName(to.name);
  if (!(await claim(`move:${userId}`, 600, HOUR))) {
    throw new UserError("You are moving feeds very fast. Try again in an hour");
  }
  const own = fragment`channels.id = ${id} AND user_id = ${userId}`;
  const move = () => {
    switch (to.kind) {
      case "none":
        return sql`UPDATE channels SET folder_id = NULL WHERE ${own} RETURNING 1`;
      case "folder":
        return sql`
          UPDATE channels SET folder_id = ${to.id} WHERE ${own}
            AND EXISTS (SELECT 1 FROM folders WHERE id = ${to.id} AND user_id = ${userId})
          RETURNING 1`;
      case "new": // or one that already has this name
        return sql`
          WITH folder AS (
            INSERT INTO folders (user_id, name) SELECT user_id, ${to.name} FROM channels WHERE ${own}
            ON CONFLICT (user_id, name) DO UPDATE SET name = excluded.name
            RETURNING id
          )
          UPDATE channels SET folder_id = folder.id FROM folder WHERE ${own} RETURNING 1`;
    }
  };
  if ((await move()).length === 0) throw new UserError("That feed or folder no longer exists");
});

export const renameFolder = signedIn(async (userId: string, id: number, name: string) => {
  checkName(name);
  try {
    await sql`UPDATE folders SET name = ${name} WHERE id = ${id} AND user_id = ${userId}`;
  } catch (error) {
    throw codeOf(error) === "23505"
      ? new UserError("You already have a folder with this name")
      : error;
  }
});

// Its feeds stay.
export const removeFolder = signedIn((userId: string, id: number) =>
  sql`DELETE FROM folders WHERE id = ${id} AND user_id = ${userId}`
);

export const setFolderCollapsed = signedIn((userId: string, id: number, collapsed: boolean) =>
  sql`UPDATE folders SET collapsed = ${collapsed} WHERE id = ${id} AND user_id = ${userId}`
);
