import "server-only";
import { UserError } from "@/lib/errors";
import { articleTitle, displayDate, feedName } from "@/lib/feeds/display";
import { cleanText, isId, MAX_LENGTH } from "@/lib/highlightInput";
import type { Highlight, HighlightedArticle } from "@/lib/types";
import { accessible, NAME } from "./access";
import { signedIn } from "./auth";
import { lockForSaving, setState } from "./articles";
import { isDatabaseFull, lockUser, type Sql, sql, transaction, only } from "./db";

// All highlights and notes of a user, which one page shows at once
const MAX_BYTES = 2_000_000;

const checkText = (text: unknown, message: string) => {
  const clean = cleanText(text);
  if (clean.length > MAX_LENGTH) throw new UserError(message);
  return clean;
};
const checkNote = (note: unknown) => checkText(note, "Use at most 10,000 characters");

// Called after the change, which the error undoes.
const checkRoom = async (sql: Sql, userId: string) => {
  const { size } = only(await sql<{ size: number }>`
    SELECT coalesce(sum(octet_length(quote) + octet_length(note) + octet_length(title)
      + octet_length(link) + octet_length(feed_name)), 0)::float8 AS size
    FROM highlights WHERE user_id = ${userId}`);
  if (size > MAX_BYTES || (await isDatabaseFull(sql))) {
    throw new UserError(
      "There is no room for more highlights and notes. Remove some of them first"
    );
  }
};

export const listItemHighlights = signedIn((userId: string, itemId: number) =>
  sql<Highlight>`
    SELECT id, quote, position, note FROM highlights
    WHERE user_id = ${userId} AND item_id = ${itemId} ORDER BY position, id`
);

// By article, the one highlighted last first, also those that are gone. In an
// article, in the order of its text, after the notes on all of it.
export const listHighlights = signedIn(async (userId: string) => {
  const rows = await sql<
    Highlight & {
      item_id: number;
      title: string;
      link: string;
      feed_name: string;
      published_at: Date | null;
      list_id: string | null;
    }
  >`
    SELECT highlights.id, highlights.item_id, quote, position, note, highlights.title,
      highlights.link, feed_name, highlights.published_at,
      coalesce(channels.id::text, CASE WHEN saved_at IS NOT NULL THEN 'saved' END) AS list_id
    FROM highlights LEFT JOIN items ON items.id = highlights.item_id
      LEFT JOIN channels ON channels.feed_id = items.feed_id AND channels.user_id = ${userId}
      LEFT JOIN item_states ON item_states.item_id = items.id AND item_states.user_id = ${userId}
    WHERE highlights.user_id = ${userId}
    ORDER BY max(highlights.created_at) OVER (PARTITION BY highlights.item_id) DESC,
      max(highlights.id) OVER (PARTITION BY highlights.item_id) DESC,
      quote <> '', position, highlights.id`;

  const articles = new Map<number, HighlightedArticle>();
  for (const { id, quote, position, note, ...row } of rows) {
    const article = articles.get(row.item_id) ?? {
      id: row.item_id,
      listId: row.list_id,
      title: articleTitle(row.title),
      feedName: row.feed_name,
      date: displayDate(row.published_at),
      link: row.link,
      highlights: [],
    };
    article.highlights.push({ id, quote, position, note });
    articles.set(row.item_id, article);
  }
  return [...articles.values()];
});

// Also saves the article, or a clean-up would delete it, unless the user has no
// room for that. `replaces` are highlights that this one covers.
export const addHighlight = signedIn((
  userId: string,
  itemId: number,
  input: Omit<Highlight, "id">,
  replaces: number[]
) => {
  const quote = checkText(input.quote, "Select a shorter passage, at most 10,000 characters");
  const note = checkNote(input.note);
  const position = isId(input.position) ? input.position : 0;
  if (!quote && !note) throw new UserError("There is nothing to keep");

  return transaction(async (sql) => {
    const hasRoom = (await lockForSaving(sql, userId, [itemId])).size === 0;
    const [item] = await sql<{
      title: string;
      link: string;
      published_at: Date | null;
      saved: boolean;
      name: string | null;
      url: string;
    }>`
      SELECT items.title, link, published_at, saved_at IS NOT NULL AS saved,
        ${NAME} AS name, feeds.url
      FROM ${accessible(userId)} AND items.id = ${itemId}`;
    if (!item) throw new UserError("This article is no longer available");

    await sql`
      DELETE FROM highlights
      WHERE user_id = ${userId} AND item_id = ${itemId} AND id = ANY (${replaces}::int[])`;
    const { id } = only(await sql<{ id: number }>`
      INSERT INTO highlights
        (user_id, item_id, quote, position, note, title, link, feed_name, published_at)
      VALUES (${userId}, ${itemId}, ${quote}, ${position}, ${note}, ${item.title}, ${item.link},
        ${feedName(item)}, ${item.published_at})
      RETURNING id`);
    await checkRoom(sql, userId);
    if (hasRoom) await setState(sql, userId, [itemId], "saved", true);
    // Whether the article is saved now, and whether it was before
    return { id, saved: hasRoom || item.saved, wasSaved: item.saved };
  });
});

export const setNote = signedIn((userId: string, id: number, text: string) => {
  const note = checkNote(text);
  return transaction(async (sql) => {
    await lockUser(sql, userId);
    const changed = await sql`
      UPDATE highlights SET note = ${note} WHERE id = ${id} AND user_id = ${userId} RETURNING 1`;
    if (changed.length === 0) throw new UserError("This highlight no longer exists");
    await checkRoom(sql, userId);
  });
});

export const removeHighlight = signedIn((userId: string, id: number) =>
  sql`DELETE FROM highlights WHERE user_id = ${userId} AND id = ${id}`
);
