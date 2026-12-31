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

  const [found = -1] = [solid.lastIndexOf(wanted, position), solid.indexOf(wanted, position)]
    .filter((index) => index >= 0)
    .sort((a, b) => Math.abs(a - position) - Math.abs(b - position));
  const start = offsets[found];
  const last = offsets[found + wanted.length - 1];
  return start === undefined || last === undefined ? null : { start, end: last + 1 };
};

// Without whitespace at its ends, null if nothing is left.
export const trimSpan = (text: string, { start, end }: Span): Span | null => {
  while (start < end && /\s/.test(text.charAt(start))) start++;
  while (end > start && /\s/.test(text.charAt(end - 1))) end--;
  return end > start ? { start, end } : null;
};

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

// Scripts that put no spaces between words
const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

// Where the word with this character starts or ends. Punctuation belongs to it.
export const wordEdge = (text: string, index: number, edge: "start" | "end") => {
  let start = index;
  let end = index;
  while (start > 0 && !/\s/.test(text.charAt(start - 1))) start--;
  while (end < text.length && !/\s/.test(text.charAt(end))) end++;

  const word = text.slice(start, end);
  if (UNSPACED.test(word)) {
    const part = new Intl.Segmenter(undefined, { granularity: "word" })
      .segment(word)
      .containing(index - start);
    if (part) {
      start += part.index;
      end = start + part.segment.length;
    }
  }
  return edge === "start" ? start : end;
};
