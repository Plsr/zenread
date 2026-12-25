import { decode } from "he";

// Postgres refuses an index entry of more than 1 MB, and the insert with it.
export const MAX_SEARCH_TEXT = 100_000;

const INLINE =
  /^<\/?(a|abbr|b|cite|code|del|em|font|i|ins|kbd|mark|q|s|small|span|strong|sub|sup|u|wbr)\b/i;

// The words of an article, for the search index only: the result is not safe
// HTML. Not a parser, because those slow down quadratically with nesting. Each
// pattern also matches when the end is missing, so none starts over.
export const searchText = (html: string) =>
  decode(
    html
      .replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|svg)\b[\s\S]*?(?:<\/\1\b[^<>]*>|$)/gi, " ")
      .replace(/<[/a-z!?][^<>]*>/gi, (tag) => (INLINE.test(tag) ? "" : " "))
  )
    // Control characters: Postgres refuses NUL, and lib/search.ts uses two.
    .replace(/[\s\p{Cc}\p{Cs}]+/gu, " ")
    .trim()
    .slice(0, MAX_SEARCH_TEXT)
    .replace(/\p{Cs}$/u, ""); // half of a character cut in two
