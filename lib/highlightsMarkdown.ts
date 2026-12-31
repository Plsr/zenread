import type { HighlightedArticle } from "./types.ts";

// Keeps a title from ending the link it is in.
const escapeTitle = (title: string) => title.replace(/[\\[\]]/g, "\\$&");
const escapeLink = (link: string) =>
  link
    .replace(/[\s<>]/g, encodeURIComponent)
    .replaceAll("(", "%28")
    .replaceAll(")", "%29");

const quoteLines = (quote: string) =>
  quote
    .split("\n")
    .map((line) => `> ${line}`.trimEnd())
    .join("\n");

// The highlights and notes of these articles, for a notes app
export const toMarkdown = (articles: HighlightedArticle[]) =>
  articles
    .map(({ title, link, feedName, date, highlights }) =>
      [
        `## ${link ? `[${escapeTitle(title)}](${escapeLink(link)})` : escapeTitle(title)}`,
        [feedName, date?.label].filter(Boolean).join(", "),
        ...highlights.flatMap(({ quote, note }) => [quote && quoteLines(quote), note]),
      ]
        .filter(Boolean)
        .join("\n\n")
    )
    .join("\n\n");
