import { createHash } from "node:crypto";
import type { Item } from "./feed.ts";

const titleAndDate = (item: Item) => JSON.stringify([item.title, item.date]);

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

// Ids or links that different articles have in common
const shared = (items: Item[], field: "id" | "link") => {
  const first = new Map<string, Item>();
  const result = new Set<string>();
  for (const item of items) {
    const other = first.get(item[field]);
    if (!other) first.set(item[field], item);
    else if (
      other.link !== item.link ||
      other.title !== item.title ||
      other.content !== item.content ||
      other.date?.getTime() !== item.date?.getTime()
    ) {
      result.add(item[field]);
    }
  }
  return result;
};

// What identifies each article within its feed: the feed's own id, else the
// link, else its title and date. An id or link that the feed repeats for
// different articles identifies none of them. Without a date, or if several
// have the same title and date, the text counts too: a duplicate after an edit
// is better than a lost article.
export const itemGuids = (items: Item[]) => {
  const ids = shared(items, "id");
  const links = shared(items, "link");
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(titleAndDate(item), (counts.get(titleAndDate(item)) ?? 0) + 1);
  }
  return items.map(
    (item) =>
      (!ids.has(item.id) && item.id) ||
      (!links.has(item.link) && item.link) ||
      hash(
        item.date && counts.get(titleAndDate(item)) === 1
          ? titleAndDate(item)
          : titleAndDate(item) + item.content
      )
  );
};
