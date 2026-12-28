import { decode } from "he";

// "cut": the text itself says that there is more. "short": it could be a teaser
// as well as a short post. "empty": there is no text, picture or player at all.
export type Teaser = "cut" | "short" | "empty";

// Feeds do not say whether they send whole articles, so this is a guess.
// Descriptions made for a list of articles are rarely longer than this.
const SHORT_TEXT = 400;
// A longer text is an article, even if it ends in "..." or "Read more".
const CUT_TEXT = 2_000;
// More than this is not looked at: it is no teaser, and would take long.
const MAX_HTML = 20_000;

const MEDIA = /<(img|video|audio|iframe)\b/i;
// What is complete as it is: something to play, code or a table.
const WHOLE = /<(video|audio|iframe|pre|table)\b/i;
const ELLIPSIS = /(…|\.\.\.)[\])}"”’»\s]*$/;
const READ_MORE =
  /^\W*(((read|see|view|learn) (the )?(more|full|rest|entire|whole)|(continue|keep) reading|full (story|article|post)|weiterlesen|mehr lesen|lire (la suite|plus)|leer más|seguir leyendo|leggi (tutto|di più)|continua a leggere|leia mais|continuar? lendo|lees (meer|verder)|læs mere|läs mer|les mer)(?!\p{L})|(more|mehr)\W*$)/iu;
// WordPress adds this to whole articles and teasers alike.
const WORDPRESS_FOOTER =
  /<p>\s*The post <a [\s\S]*?(appeared first on|first appeared on) <a [\s\S]*$/i;

const plain = (html: string) =>
  decode(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

// Whether an article, given as sanitized HTML, is probably only its beginning.
export const findTeaser = (html: string): Teaser | null => {
  if (html.length > MAX_HTML) return null;
  const article = html.replace(WORDPRESS_FOOTER, "");
  const text = plain(article);
  if (!text) return MEDIA.test(article) ? null : "empty";
  if (text.length > CUT_TEXT) return null;

  // The last link, with whatever follows it.
  const link = article.lastIndexOf("<a ");
  const last = link === -1 ? "" : plain(article.slice(link));
  if (ELLIPSIS.test(text) || (last.length < 300 && READ_MORE.test(last))) return "cut";

  return text.length < SHORT_TEXT && !WHOLE.test(article) ? "short" : null;
};
