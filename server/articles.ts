import "server-only";
import { UserError } from "@/lib/errors";
import { articleTitle, displayDate, feedName, textDirection } from "@/lib/feeds/display";
import { fitting } from "@/lib/feeds/fitting";
import { sanitizeArticle } from "@/lib/feeds/sanitize";
import { findTeaser } from "@/lib/feeds/teaser";
import { type FeedList, parseList, withoutHidden } from "@/lib/list";
import type { ArticleDetails, ListPage, ListRow, ListView, Newest } from "@/lib/types";
import { accessible, FOLLOWED, hidden, muted, NAME, OLD, savingRoom, SIZE } from "./access";
import { getSettings } from "./account";
import { signedIn } from "./auth";
import { type Channel, getChannels, getFolders, problemOf } from "./channels";
import { claim, fragment, HOUR, lockUser, type Sql, sql, transaction, when } from "./db";
import { getMutedIds, getMutes } from "./mutes";

// The one condition that says which articles a list of followed feeds has
const inList = (userId: string, list: FeedList) => {
  const own = fragment`channels.user_id = ${userId}`;
  switch (list.kind) {
    case "all":
      return fragment`${own} AND in_all`;
    case "folder":
      return fragment`${own} AND folder_id = ${list.id}`;
    case "feed":
      return fragment`${own} AND channels.id = ${list.id}`;
  }
};

// The name of the list, or undefined if the user has no such list
const findListName = async (userId: string, listId: string) => {
  const list = parseList(listId);
  switch (list?.kind) {
    case undefined:
      return undefined;
    case "all":
      return "All";
    case "saved":
      return "Saved";
    case "folder":
      return (await getFolders(userId)).find(({ id }) => id === list.id)?.name;
    case "feed":
      return (await getChannels(userId)).find(({ id }) => id === list.id)?.name;
  }
};

export const getListName = signedIn(findListName);

const PAGE = 100;

type Place = { id: number; sort: number };

// One page of a list, newest first, by a date that is never missing or in the
// future (sort_at). Pass the last article shown to get the ones after it.
const getRows = async (
  userId: string,
  list: FeedList,
  { unreadOnly, mutedIds, after }: { unreadOnly: boolean; mutedIds: number[]; after?: Place }
) => {
  const rows = await sql<
    Pick<ListRow, "id" | "title" | "excerpt" | "read" | "saved" | "sort"> & {
      published_at: Date | null;
      name: string | null;
      url: string;
    }
  >`
    SELECT items.id, items.title, excerpt, published_at, ${NAME} AS name, channels.url,
      read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
      (extract(epoch FROM sort_at) * 1000000)::float8 AS sort
    FROM feeds, ${FOLLOWED} feeds.id = items.feed_id AND ${inList(userId, list)}
      ${when(unreadOnly, fragment`AND read_at IS NULL`)}
      ${when(!list.showHidden, fragment`AND NOT ${hidden(mutedIds)}`)}
      ${when(
        after !== undefined,
        fragment`AND (sort_at, items.id) <
          ('epoch'::timestamptz + ${after?.sort}::bigint * interval '1 microsecond', ${after?.id}::int)`
      )}
    ORDER BY sort_at DESC, items.id DESC LIMIT ${PAGE + 1}`;

  return {
    rows: rows.slice(0, PAGE).map(
      ({ name, url, published_at, ...row }): ListRow => ({
        ...row,
        // Within a single feed its name would repeat on every row.
        feedName: list.kind === "feed" ? "" : feedName({ name, url }),
        title: articleTitle(row.title),
        date: displayDate(published_at),
      })
    ),
    more: rows.length > PAGE,
  };
};

// The next page of a list. The first comes with the list itself. unreadOnly is as
// in the rows shown; the setting may have changed since.
export const getMoreRows = signedIn(async (
  userId: string,
  listId: string,
  after: Place,
  unreadOnly: boolean
): Promise<Omit<ListPage, "scope">> => {
  const list = parseList(listId);
  // Reads only, but a lot.
  if (!(await claim(`more:${userId}`, 600, HOUR))) {
    throw new UserError("You are loading articles very fast. Try again in an hour");
  }
  if (list && list.kind !== "saved") {
    const mutedIds = list.showHidden ? [] : await getMutedIds(userId);
    const page = await getRows(userId, list, { unreadOnly, mutedIds, after });
    if (page.rows.length > 0 || (await findListName(userId, listId))) return page;
  }
  throw new UserError("This list does not exist any more");
});

// Newest saved first, also those of feeds the user no longer follows
const getSaved = async (userId: string) => {
  const items = await sql<{
    id: number;
    title: string;
    excerpt: string;
    published_at: Date | null;
    name: string | null; // of the feed
    url: string; // of the feed
  }>`
    SELECT items.id, items.title, excerpt, published_at,
      ${NAME} AS name, feeds.url
    FROM ${accessible(userId)} AND saved_at IS NOT NULL
    ORDER BY saved_at DESC, items.id DESC`;
  return items.map((item) => ({
    id: item.id,
    feedName: feedName(item),
    title: articleTitle(item.title),
    excerpt: item.excerpt,
    date: displayDate(item.published_at),
  }));
};

const emptyMessage = (
  list: FeedList,
  channels: Channel[],
  { hasArticles, unreadOnly }: { hasArticles: boolean; unreadOnly: boolean }
) => {
  if (hasArticles) return unreadOnly ? "No unread articles." : "All articles are hidden.";
  const [channel] = channels;
  if (!channel) {
    return list.kind === "folder"
      ? "No feeds in this folder. Choose “Move to folder” in the options of a feed."
      : "All your feeds are left out of this list. Choose “Show and hide” in the options of a feed.";
  }
  if (list.kind !== "feed") return "No articles yet.";
  const { broken, left_out, error, succeeded_at } = channel;
  if (broken || left_out) return ""; // the page says it already
  if (error) return `Could not load this feed: ${error}.`;
  return succeeded_at
    ? "This feed has no articles yet."
    : "This feed is being loaded. Try refreshing in a moment.";
};

const getFeedList = async (
  userId: string,
  list: FeedList,
  title: string
): Promise<ListView> => {
  const [all, { unreadOnly, showCounts }, mutes, mutedIds] = await Promise.all([
    getChannels(userId),
    getSettings(userId),
    getMutes(userId),
    getMutedIds(userId),
  ]);
  const channels = all.filter((channel) => {
    if (list.kind === "all") return channel.in_all;
    return (list.kind === "feed" ? channel.id : channel.folder_id) === list.id;
  });

  // The highest article id of each subscription, whether anything in it is unread,
  // and how many articles are hidden, counting only those that showing them would
  // add. Before the articles: what arrives in between must not count as seen.
  const feeds = await sql<{
    id: number;
    newest: number;
    unread: boolean;
    old: number;
    muted: number;
  }>`
    SELECT id, max(item_id) AS newest,
      bool_or(unread AND (${list.showHidden} OR NOT (old OR muted))) AS unread,
      count(*) FILTER (WHERE old AND NOT muted AND (unread OR NOT ${unreadOnly}))::int AS old,
      count(*) FILTER (WHERE muted AND (unread OR NOT ${unreadOnly}))::int AS muted
    FROM (
      SELECT channels.id, items.id AS item_id, read_at IS NULL AS unread,
        ${OLD} AS old, ${muted(mutedIds)} AS muted
      FROM ${FOLLOWED} ${inList(userId, list)}
      OFFSET 0 -- so that each condition is evaluated once
    ) AS list GROUP BY id`;
  const page = await getRows(userId, list, { unreadOnly, mutedIds });

  return {
    kind: "feeds",
    title,
    page: {
      ...page,
      scope: [
        unreadOnly,
        mutes.map(({ id }) => id).join("."),
        ...channels.map((channel) => `${channel.id}:${channel.hide_after_days}`),
      ].join(),
    },
    newest: feeds.map(({ id, newest }) => [id, newest]),
    hasUnread: feeds.some(({ unread }) => unread),
    old: feeds.reduce((sum, { old }) => sum + old, 0),
    muted: feeds.reduce((sum, { muted }) => sum + muted, 0),
    showCounts,
    showHidden: list.showHidden,
    unreadOnly,
    emptyMessage: emptyMessage(list, channels, { hasArticles: feeds.length > 0, unreadOnly }),
    // In a combined list, the sidebar marks the feeds with a problem.
    problem: list.kind === "feed" ? problemOf(channels[0]) : null,
  };
};

export const getList = signedIn(async (userId: string, listId: string): Promise<ListView> => {
  const list = parseList(listId);
  if (list?.kind === "saved") return { kind: "saved", articles: await getSaved(userId) };

  const title = await findListName(userId, listId);
  if (!list || title === undefined) {
    const kind = listId.startsWith("folder-") ? "Folder" : "Feed";
    return { kind: "error", message: `${kind} not found.` };
  }
  try {
    return await getFeedList(userId, list, title);
  } catch (error) {
    if (error instanceof UserError) return { kind: "error", message: error.message };
    throw error;
  }
});

// Undefined if the user has no such article in this list
export const getArticle = signedIn(async (
  userId: string,
  listId: string,
  itemId: number
): Promise<ArticleDetails | undefined> => {
  const [item] = await sql<{
    id: number;
    title: string;
    link: string;
    content: string | null; // unsafe HTML, null if too long to show
    published_at: Date | null;
    base_url: string; // of the feed, for articles without a link
    read: boolean;
    saved: boolean;
    channel_id: number | null; // null if the user no longer follows the feed
    name: string | null; // of the feed
    url: string; // of the feed
  }>`
    SELECT items.id, items.title, link, content, published_at, base_url,
      read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
      channels.id AS channel_id, ${NAME} AS name, feeds.url
    FROM ${accessible(userId)} AND items.id = ${itemId}`;
  // Saved articles of feeds the user no longer follows are only in "Saved".
  if (!item || (listId !== "saved" && item.channel_id === null)) return;

  const { id, link, read, saved } = item;
  const html = item.content === null ? null : sanitizeArticle(item.content, link || item.base_url);
  // Without a link there is nowhere to send the reader.
  const kind = html === null || !link ? null : findTeaser(html);
  return {
    id,
    link,
    read,
    saved,
    feedName: withoutHidden(listId) === String(item.channel_id) ? "" : feedName(item),
    title: articleTitle(item.title),
    date: displayDate(item.published_at),
    body: html === null ? null : { html, direction: textDirection(html) },
    teaser: kind && { kind, site: new URL(link).hostname.replace(/^www\./, "") },
  };
});

// Marks articles as read or saved, or not. Unread keeps the row, so that
// start_channels does not mark it read again. What is already set keeps its time.
// Returns the articles the user can access.
export const setState = async (
  sql: Sql,
  userId: string,
  itemIds: number[],
  state: "read" | "saved",
  value: boolean
) => {
  const column = state === "read" ? fragment`read_at` : fragment`saved_at`;
  return sql<{ item_id: number }>`
    INSERT INTO item_states AS state (user_id, item_id, ${column})
    SELECT ${userId}, items.id, CASE WHEN ${value} THEN now() END
    FROM ${accessible(userId)} AND items.id = ANY (${itemIds}::int[])
    ORDER BY items.id
    ON CONFLICT (user_id, item_id) DO UPDATE
      SET ${column} = CASE WHEN ${value} THEN coalesce(state.${column}, now()) END
    RETURNING item_id`;
};

export const setRead = signedIn((userId: string, itemId: number, read: boolean) =>
  setState(sql, userId, [itemId], "read", read)
);

// Call this before saving articles. Returns those the user has no room to save, not
// counting those that are saved already. Locks the feeds and the user: a clean-up
// that may be deleting these articles is waited for, and the next one waits, since
// a DELETE would not notice that they were saved meanwhile.
export const lockForSaving = async (sql: Sql, userId: string, itemIds: number[]) => {
  await sql`
    SELECT 1 FROM feeds WHERE id IN (SELECT feed_id FROM items WHERE id = ANY (${itemIds}::int[]))
    ORDER BY id FOR SHARE`;
  await lockUser(sql, userId);
  const items = await sql<{ id: number; size: number; room: number }>`
    SELECT id, ${SIZE} AS size, room
    FROM items, (SELECT ${savingRoom(fragment`${userId}`)}::float8 AS room) AS saved
    WHERE id = ANY (${itemIds}::int[])
      AND feed_id IN (SELECT feed_id FROM channels WHERE user_id = ${userId})
      AND NOT EXISTS (SELECT 1 FROM item_states
        WHERE item_id = items.id AND user_id = ${userId} AND saved_at IS NOT NULL)
    ORDER BY id DESC`;
  const fits = fitting(
    items.map(({ size }) => size),
    items.map(() => -1),
    items[0]?.room ?? 0
  );
  return new Set(items.filter((_, i) => !fits[i]).map(({ id }) => id));
};

// Unsaving an article of a feed the user no longer follows makes it unavailable,
// so without `confirmed`, this changes nothing and returns "confirm".
export const saveArticle = signedIn((
  userId: string,
  itemId: number,
  { saved, confirmed }: { saved: boolean; confirmed: boolean }
) =>
  transaction(async (sql): Promise<"done" | "confirm"> => {
    if (!saved && !confirmed) {
      // Locked, so that the subscription cannot end in between.
      const followed = await sql`
        SELECT 1 FROM items JOIN channels USING (feed_id)
        WHERE items.id = ${itemId} AND user_id = ${userId} FOR KEY SHARE OF channels`;
      if (followed.length === 0) return "confirm";
    }
    const tooLarge = await lockForSaving(sql, userId, [itemId]);
    if (saved && tooLarge.size > 0) {
      throw new UserError(
        "Your saved articles have reached the limit of 100 MB. Remove some of them first"
      );
    }
    const changed = await setState(sql, userId, [itemId], "saved", saved);
    if (changed.length === 0) throw new UserError("This article is no longer available");
    return "done";
  }));

// Pass `newest` from the list the user saw: ids only grow within a feed, so
// articles that arrived since stay unread, whatever their date. Hidden articles
// stay unread too, unless the list showed them. Returns what undoMarkAllRead
// needs, or null if nothing was unread.
export const markAllRead = signedIn(async (userId: string, newest: Newest, showHidden: boolean) => {
  const mutedIds = showHidden ? [] : await getMutedIds(userId);
  const [result] = await sql<{ marked: number }>`
    WITH marked AS (
      INSERT INTO item_states AS state (user_id, item_id, read_at)
      SELECT channels.user_id, items.id, now()
      FROM (
          -- A feed sent several times would multiply its articles.
          SELECT channel_id, max(newest) AS newest
          FROM unnest(${newest.map(([feed]) => feed)}::int[], ${newest.map(([, item]) => item)}::int[])
            AS sent (channel_id, newest)
          GROUP BY channel_id
        ) AS seen
        JOIN channels ON channels.id = channel_id AND channels.user_id = ${userId}
        JOIN items ON items.feed_id = channels.feed_id AND items.id <= newest
        LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
      WHERE ${showHidden} OR NOT ${hidden(mutedIds)}
      ORDER BY items.id
      ON CONFLICT (user_id, item_id) DO UPDATE
        SET read_at = excluded.read_at + interval '1 microsecond'
      WHERE state.read_at IS NULL
      RETURNING 1
    )
    SELECT (extract(epoch FROM now()) * 1000000)::float8 AS marked
    WHERE EXISTS (SELECT FROM marked)`;
  return result?.marked ?? null;
});

// Pass what markAllRead returned. Articles opened since then stay read. Rows that it
// added are deleted again, unless the article was saved since: with a row, an
// article is never hidden for its age.
export const undoMarkAllRead = signedIn(async (userId: string, marked: number, opened: number[]) => {
  const added = fragment`timestamptz 'epoch' + ${marked}::float8 * interval '1 microsecond'`;
  await sql`
    WITH added AS (
      DELETE FROM item_states
      WHERE user_id = ${userId} AND item_id <> ALL (${opened}::int[]) AND saved_at IS NULL
        AND read_at = ${added}
    )
    UPDATE item_states SET read_at = NULL
    WHERE user_id = ${userId} AND item_id <> ALL (${opened}::int[])
      AND (read_at = ${added} + interval '1 microsecond'
        OR saved_at IS NOT NULL AND read_at = ${added})`;
});
