const MAX_QUERY = 200;

// What Postgres would split or drop: scripts without spaces between words (the
// ranges in the SQL function words), and names such as C++ and C#. Articles
// must contain these literally.
const LITERAL =
  /[+#\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\u{20000}-\u{3ffff}]/u;

// The words of a search. The others also match as the beginning of a word.
export const parseQuery = (query: string) => {
  const words = query
    .slice(0, MAX_QUERY)
    .toWellFormed()
    .split(/[\s\p{Cc}]+/u)
    // Punctuation around a word is not part of it.
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}+#]+$/gu, ""))
    .filter(Boolean);

  return {
    literal: words.filter((word) => LITERAL.test(word)),
    other: words.filter((word) => !LITERAL.test(word)),
  };
};

export type Query = ReturnType<typeof parseQuery>;

const escape = (word: string) => word.replace(/[!-/:-@[-`{-~]/g, "\\$&");

// Finds the first match; for Postgres, ignoring case.
export const matchPattern = ({ literal, other }: Query) =>
  [...literal.map(escape), ...other.map((word) => `\\m${escape(word)}`)].join("|");

const LENGTH = 220;

// The text around the first match, given a part of the article that starts
// shortly before it. \u0001 and \u0002 enclose the matches.
export const makeExcerpt = (
  part: string,
  isStart: boolean, // of the article
  { literal, other }: Query
) => {
  const escapeJs = (word: string) => word.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  const matches = new RegExp(
    [
      ...literal.map(escapeJs),
      ...other.map(
        (word) => `(?<![\\p{L}\\p{N}])${escapeJs(word)}[\\p{L}\\p{M}\\p{N}]*`
      ),
    ].join("|"),
    "giu"
  );
  const whole = isStart ? part : part.replace(/^\S{0,30}\s/, "");
  const cut =
    whole.length > LENGTH
      ? `${whole.slice(0, LENGTH).replace(/\s\S{0,30}$|\p{Cs}$/u, "")}…`
      : whole;

  return (isStart ? "" : "…") + cut.replace(matches, "\u0001$&\u0002");
};
