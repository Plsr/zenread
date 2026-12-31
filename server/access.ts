import "server-only";
import { type Fragment, fragment } from "./db";

// Feeds and articles are shared by all users: every query must go through a
// subscription or the user's own item_states.

// For single articles: those of a followed feed and those the user saved
export const accessible = (userId: string) => fragment`
  items JOIN feeds ON feeds.id = items.feed_id
    LEFT JOIN channels ON channels.feed_id = feeds.id AND channels.user_id = ${userId}
    LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = ${userId}
  WHERE (channels.id IS NOT NULL OR saved_at IS NOT NULL)`;

// For lists. Goes on with a condition on channels.user_id.
export const FOLLOWED = fragment`
  items JOIN channels USING (feed_id)
    LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = channels.user_id
  WHERE`;

// What the user calls the feed, else what it calls itself. May be null.
export const NAME = fragment`coalesce(nullif(channels.name, ''), nullif(feeds.title, ''))`;

// Articles a feed hides for their age. Any row in item_states prevents it: the
// article was read, saved, or marked as unread on purpose.
export const OLD = fragment`(hide_after_days IS NOT NULL AND item_states.item_id IS NULL
  AND sort_at < now() - hide_after_days * interval '1 day')`;

// Articles with a muted word, read or not, unless saved
export const muted = (ids: number[]) =>
  fragment`(saved_at IS NULL AND items.id = ANY (${ids}::int[]))`;

// The one condition for articles that no list shows. Pass the ids from getMutedIds.
export const hidden = (mutedIds: number[]) => fragment`(${OLD} OR ${muted(mutedIds)})`;

// The columns of items that hold text from feeds and pages
export const SIZE = fragment`(octet_length(guid) + octet_length(title) + octet_length(link)
  + octet_length(excerpt) + coalesce(octet_length(content), 0))`;

// How many more bytes a user can save, negative if over the limit. No clean-up
// may delete saved articles.
export const savingRoom = (user: Fragment) => fragment`(
  SELECT ${100 * 1024 * 1024}::bigint - coalesce(sum(${SIZE}), 0)
  FROM item_states JOIN items ON items.id = item_id
  WHERE user_id = ${user} AND saved_at IS NOT NULL)`;
