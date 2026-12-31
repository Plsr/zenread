// A list of articles, named by the first part of its address: "all", "saved",
// "folder-7", or "42" for the subscription with that id. With "-hidden" after it,
// the list includes the articles its feeds hide.
export type FeedList = (
  | { kind: "all" }
  | { kind: "folder"; id: number }
  | { kind: "feed"; id: number }
) & { showHidden: boolean };
export type List = FeedList | { kind: "saved" };

export const withoutHidden = (key: string) => key.replace(/-hidden$/, "");

export const parseList = (key: string): List | undefined => {
  if (key === "saved") return { kind: "saved" };
  const name = withoutHidden(key);
  const showHidden = name !== key;
  if (name === "all") return { kind: "all", showHidden };

  const [, folder, digits] = name.match(/^(folder-)?([1-9]\d{0,9})$/) ?? [];
  const id = Number(digits);
  // Postgres raises an error for larger ids.
  if (!digits || id >= 2 ** 31) return;
  return { kind: folder ? "folder" : "feed", id, showHidden };
};

type Row = { id: number; sort: number; read: boolean };
type Page<T> = { rows: T[]; more: boolean };

const compare = (a: Row, b: Row) => b.sort - a.sort || b.id - a.id;

// Brings a list on screen up to date with its newly loaded first page. Rows
// from further pages stay. With keep, so do rows missing from the page: "Unread
// only" leaves out what was just read, but it must not vanish under the reader.
// With "read" only those marked read already, for a list from an earlier visit.
export const mergeRows = <T extends Row>(
  shown: Page<T>,
  page: Page<T>,
  keep: "all" | "read" | false
): Page<T> => {
  const ids = new Set(page.rows.map(({ id }) => id));
  const last = page.more ? page.rows.at(-1) : undefined;
  const isFurther = (row: T) => last !== undefined && compare(last, row) < 0;
  // All rows come after the page: articles in between would be missing.
  if (last && shown.rows.every(isFurther)) return page;

  const missing = shown.rows.filter(({ id }) => !ids.has(id));
  const further = missing.filter(isFurther);
  const read = missing
    .filter((row) => keep && !isFurther(row) && (keep === "all" || row.read))
    .map((row) => ({ ...row, read: true }));

  return {
    rows: [...page.rows, ...read, ...further].sort(compare),
    more: further.length > 0 ? shown.more : page.more,
  };
};
