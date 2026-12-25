import { getUserId } from "./auth";
import { isDatabaseFull, pool } from "./db";
import { LoadError } from "./fetchUrl";
import { loadFullText } from "./fullText";
import { claim, HOUR } from "./limits";
import type { List } from "./list";
import { getMuted } from "./mutes";
import { canSave, roomToSave, transaction } from "./refresh";

export type ListItem = {
  id: number;
  channel_id: number;
  title: string; // may be empty
  excerpt: string; // plain text
  published_at: Date | null;
  read: boolean;
  sort: number; // the date it is sorted by, in microseconds
};

export type FullItem = Omit<ListItem, "channel_id" | "excerpt" | "sort"> & {
  link: string; // may be empty
  base_url: string; // of the feed, for articles without a link
  content: string | null; // unsafe HTML, null if too long to show
  saved: boolean;
  channel_id: number | null; // null if the user no longer follows the feed
  name: string | null; // of the feed
  url: string; // of the feed
};

export type SavedItem = Omit<ListItem, "channel_id" | "read" | "sort"> &
  Pick<FullItem, "name" | "url">;

// Items are shared by all users: every query must go through a subscription or
// the user's own item_states. This one is for single items, with the user's id
// as $1: allowed are those of a followed feed and those the user saved.
export const ACCESSIBLE = `
  items JOIN feeds ON feeds.id = items.feed_id
    LEFT JOIN channels ON channels.feed_id = feeds.id AND channels.user_id = $1
    LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = $1
  WHERE (channels.id IS NOT NULL OR saved_at IS NOT NULL)`;

// The one condition that says which articles a list of followed feeds has.
const IN_LIST = `channels.user_id = $1
  AND ($2::int IS NULL OR channels.id = $2)
  AND ($3::int IS NULL OR folder_id = $3)
  AND (in_all OR $2 IS NOT NULL OR $3 IS NOT NULL)`;

// Articles a feed hides for their age. Any row in item_states prevents it: the
// article was read, saved, or marked as unread on purpose.
const OLD = `(hide_after_days IS NOT NULL AND item_states.item_id IS NULL
  AND sort_at < now() - hide_after_days * interval '1 day')`;

// Articles with a muted word, read or not, unless saved. Pass the parameter that
// holds the result of getMuted.
const muted = (ids: string) => `(saved_at IS NULL AND items.id = ANY (${ids}::int[]))`;

export const hidden = (ids: string) => `(${OLD} OR ${muted(ids)})`;

const PAGE = 100;

// Newest first, by a date that is never missing or in the future (sort_at).
// Pass the last article shown to get the ones after it.
export const getItems = async (
  { channelId, folderId, showHidden }: List,
  unreadOnly: boolean,
  after?: { id: number; sort: number }
) => {
  const res = await pool.query<ListItem>(
    `SELECT items.id, channels.id AS channel_id, title, excerpt, published_at,
       read_at IS NOT NULL AS read,
       (extract(epoch FROM sort_at) * 1000000)::float8 AS sort
     FROM items JOIN channels USING (feed_id)
       LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
     WHERE ${IN_LIST}
       AND (NOT $4 OR read_at IS NULL)
       AND ($7 OR NOT ${hidden("$8")})
       AND ($5::bigint IS NULL OR
         (sort_at, items.id) < ('epoch'::timestamptz + $5 * interval '1 microsecond', $6::int))
     ORDER BY sort_at DESC, items.id DESC LIMIT ${PAGE + 1}`,
    [await getUserId(), channelId, folderId, unreadOnly, after?.sort, after?.id, showHidden, await getMuted()]
  );
  return { items: res.rows.slice(0, PAGE), more: res.rows.length > PAGE };
};

// For "Mark all as read": the highest article id of each subscription in the
// list, and whether anything in it is unread. Also how many articles are hidden,
// counting only those that showing them would add.
export const getNewest = async (
  { channelId, folderId, showHidden }: List,
  unreadOnly: boolean
) => {
  const res = await pool.query<{
    id: number;
    newest: number;
    unread: boolean;
    old: number;
    muted: number;
  }>(
    `SELECT id, max(item_id) AS newest,
       bool_or(unread AND ($4 OR NOT (old OR muted))) AS unread,
       count(*) FILTER (WHERE old AND NOT muted AND (unread OR NOT $5))::int AS old,
       count(*) FILTER (WHERE muted AND (unread OR NOT $5))::int AS muted
     FROM (
       SELECT channels.id, items.id AS item_id, read_at IS NULL AS unread,
         ${OLD} AS old, ${muted("$6")} AS muted
       FROM items JOIN channels USING (feed_id)
         LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
       WHERE ${IN_LIST}
       OFFSET 0 -- so that each condition is evaluated once
     ) AS list GROUP BY id`,
    [await getUserId(), channelId, folderId, showHidden, unreadOnly, await getMuted()]
  );
  const sum = (key: "old" | "muted") =>
    res.rows.reduce((total, row) => total + row[key], 0);
  return {
    newest: res.rows.map((row): [number, number] => [row.id, row.newest]),
    hasUnread: res.rows.some((row) => row.unread),
    old: sum("old"),
    muted: sum("muted"),
  };
};

// Newest saved first, also those of feeds the user no longer follows.
export const getSavedItems = async () => {
  const res = await pool.query<SavedItem>(
    `SELECT items.id, items.title, excerpt, published_at,
       coalesce(channels.name, feeds.title) AS name, feeds.url
     FROM item_states JOIN items ON items.id = item_id
       JOIN feeds ON feeds.id = items.feed_id
       LEFT JOIN channels ON channels.feed_id = feeds.id AND channels.user_id = $1
     WHERE item_states.user_id = $1 AND saved_at IS NOT NULL
     ORDER BY saved_at DESC, items.id DESC`,
    [await getUserId()]
  );
  return res.rows;
};

// Ids come from the browser; Postgres raises an error for anything else.
const isId = (id: number) => Number.isInteger(id) && Math.abs(id) <= 2 ** 31 - 1;

export const getItem = async (itemId: number) => {
  if (!isId(itemId)) return;

  const res = await pool.query<FullItem>(
    `SELECT items.id, items.title, link, content, published_at, base_url,
       read_at IS NOT NULL AS read, saved_at IS NOT NULL AS saved,
       channels.id AS channel_id, coalesce(channels.name, feeds.title) AS name, feeds.url
     FROM ${ACCESSIBLE} AND items.id = $2`,
    [await getUserId(), itemId]
  );
  return res.rows[0] as FullItem | undefined;
};

// Unread keeps the row, so that start_channels does not mark it read again.
export const setRead = async (itemId: number, read: boolean) => {
  await pool.query(
    `INSERT INTO item_states (user_id, item_id, read_at)
     SELECT $1, items.id, CASE WHEN $3 THEN now() END
     FROM ${ACCESSIBLE} AND items.id = $2
     ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at`,
    [await getUserId(), itemId, read]
  );
};

// Unsaving an article of a feed the user no longer follows makes it unavailable,
// so without confirmed, this changes nothing and returns "unconfirmed".
export const setSaved = async (
  itemId: number,
  saved: boolean,
  confirmed: boolean
): Promise<"done" | "gone" | "unconfirmed" | "full"> => {
  const userId = await getUserId();
  if (!userId) return "gone";

  return transaction(async (client) => {
    if (!saved && !confirmed) {
      // Locked, so that the subscription cannot end in between.
      const followed = await client.query(
        `SELECT 1 FROM items JOIN channels USING (feed_id)
         WHERE items.id = $1 AND user_id = $2 FOR KEY SHARE OF channels`,
        [itemId, userId]
      );
      if (!followed.rowCount) return "unconfirmed";
    }
    // Waits for a clean-up that may be deleting this article, and makes the
    // next one wait: a DELETE would not notice that it was saved meanwhile.
    await client.query(
      "SELECT 1 FROM feeds WHERE id = (SELECT feed_id FROM items WHERE id = $1) FOR SHARE",
      [itemId]
    );
    if (saved && !(await canSave(client, userId, itemId))) return "full";
    // Saving twice keeps the place in the list.
    const res = await client.query(
      `INSERT INTO item_states AS state (user_id, item_id, saved_at)
       SELECT $1, items.id, CASE WHEN $3 THEN now() END
       FROM ${ACCESSIBLE} AND items.id = $2
       ON CONFLICT (user_id, item_id) DO UPDATE
         SET saved_at = CASE WHEN $3 THEN coalesce(state.saved_at, now()) END`,
      [userId, itemId, saved]
    );
    return res.rowCount ? "done" : "gone";
  });
};

// Pass what getNewest returned with the list the user saw: ids only grow within
// a feed, so articles that arrived since stay unread, whatever their date.
// Hidden articles stay unread too, unless the list showed them.
export const markAllRead = async (
  newest: [number, number][],
  showHidden: boolean
) => {
  await pool.query(
    `INSERT INTO item_states AS state (user_id, item_id, read_at)
     SELECT channels.user_id, items.id, now()
     FROM (
         -- A feed sent several times would multiply its articles.
         SELECT channel_id, max(newest) AS newest
         FROM unnest($2::int[], $3::int[]) AS sent (channel_id, newest)
         GROUP BY channel_id
       ) AS seen
       JOIN channels ON channels.id = channel_id AND channels.user_id = $1
       JOIN items ON items.feed_id = channels.feed_id AND items.id <= newest
       LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
     WHERE $4 OR NOT ${hidden("$5")}
     ORDER BY items.id
     ON CONFLICT (user_id, item_id) DO UPDATE SET read_at = excluded.read_at
     WHERE state.read_at IS NULL`,
    [
      await getUserId(),
      newest.map(([id]) => id),
      newest.map(([, id]) => id),
      showHidden,
      showHidden ? [] : await getMuted(),
    ]
  );
};

// Per feed: feeds and their pages may be made up just to fill the disk.
const MAX_FULL_TEXTS = 5_000_000; // bytes

type FullText = { html: string; url: string; fetchedAt: Date };

// The text from the article's own page: the stored one if any reader has asked
// before, else extracted now. Throws a LoadError if that fails, and returns
// nothing if the user can no longer open the article.
export const getFullText = async (itemId: number): Promise<FullText | undefined> => {
  const userId = await getUserId();
  if (!userId || !isId(itemId)) return;

  const res = await pool.query<{
    link: string;
    content: string | null;
    full_html: string | null;
    full_base_url: string;
    full_fetched_at: Date;
  }>(
    `SELECT link, content, full_html, full_base_url, full_fetched_at
     FROM ${ACCESSIBLE} AND items.id = $2`,
    [userId, itemId]
  );
  const [item] = res.rows;
  if (!item?.link) return;

  if (item.full_html !== null) {
    return {
      html: item.full_html,
      url: item.full_base_url,
      fetchedAt: item.full_fetched_at,
    };
  }

  if (!(await claim(`full:${userId}`, 60, HOUR))) {
    throw new LoadError("You have loaded 60 articles in an hour. Try again later");
  }
  const { html, url } = await loadFullText(item.link, item.content ?? "");
  const text = { html, url, fetchedAt: new Date() };
  // Without room, the reader still gets the text, but it is not kept.
  if (await isDatabaseFull()) return text;
  await pool.query(
    `UPDATE items SET full_html = $2, full_base_url = $3, full_fetched_at = now(),
       search_text = NULL
     WHERE id = $1 AND $4 >= octet_length($2) + (
       SELECT coalesce(sum(octet_length(full_html)), 0) FROM items AS others
       WHERE others.feed_id = items.feed_id
     ) AND (
       NOT EXISTS (SELECT 1 FROM item_states WHERE item_id = $1 AND saved_at IS NOT NULL)
       OR EXISTS (
         SELECT 1 FROM item_states AS saver WHERE item_id = $1 AND saved_at IS NOT NULL
           AND ${roomToSave("saver.user_id", "octet_length($2)")}
       )
     )`,
    [itemId, html, url, MAX_FULL_TEXTS]
  );
  return text;
};
