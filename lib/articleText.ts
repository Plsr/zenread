// Where a highlight is in the text of an article. Whitespace does not count, since
// a feed may change it, and quotes have line breaks where paragraphs end. So a
// position is the number of other characters before it.

export type Span = { start: number; end: number }; // in the text, with whitespace

export type ArticleText = {
  text: string;
  solid: string; // without whitespace
  offsets: number[]; // of each character of solid in text
};

export const indexText = (text: string): ArticleText => {
  const offsets: number[] = [];
  let solid = "";
  for (const { 0: word, index } of text.matchAll(/\S+/g)) {
    solid += word;
    for (let i = 0; i < word.length; i++) offsets.push(index + i);
  }
  return { text, solid, offsets };
};

export const positionOf = ({ text }: ArticleText, start: number) =>
  text.slice(0, start).replace(/\s+/g, "").length;

// Where the quote is now, nearest to where it was, or null if the article no
// longer has it.
export const findQuote = (
  { solid, offsets }: ArticleText,
  quote: string,
  position: number
): Span | null => {
  const wanted = quote.replace(/\s+/g, "");
  if (!wanted) return null;

  const before = solid.lastIndexOf(wanted, position);
  const after = solid.indexOf(wanted, position);
  if (before < 0 && after < 0) return null;
  const found =
    before < 0 || (after >= 0 && after - position < position - before) ? after : before;
  return { start: offsets[found], end: offsets[found + wanted.length - 1] + 1 };
};

// Without whitespace at its ends, null if nothing is left.
export const trimSpan = (text: string, { start, end }: Span): Span | null => {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return end > start ? { start, end } : null;
};

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
