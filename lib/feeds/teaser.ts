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
// At the end of a sentence or in brackets of its own, unlike "log(...)" in code.
const ELLIPSIS = /((…|\.\.\.)|(^|\s)[[(]\s?(…|\.\.\.)\s?[\])])["”’»\s]*$/;
// What a link to the rest says. It may go on with the title of the article.
const READ_MORE =
  /^[^\p{L}\p{N}]*(((read|see) (the )?(more|full|rest|entire|whole)(?! about)|(continue|keep) reading|full (story|article|post)|weiterlesen|mehr lesen|lire (la suite|plus)|leer más|seguir leyendo|leggi (tutto|di più)|continua a leggere|leia mais|continuar? lendo|lees (meer|verder)|læs mere|läs mer|les mer)(?!\p{L})|(more|mehr)[^\p{L}\p{N}]*$)/iu;
// WordPress ends whole articles and teasers alike with this paragraph.
const WORDPRESS_FOOTER =
  /^<p>\s*The post <a .*(appeared first on|first appeared on) <a [^<]*<\/a>[.\s]*<\/p>\s*$/is;

const plain = (html: string) =>
  decode(html.replace(/<[^<>]*>/g, " ")).replace(/\s+/g, " ").trim();

// Whether an article, given as sanitized HTML, is probably only its beginning.
export const findTeaser = (html: string): Teaser | null => {
  if (html.length > MAX_HTML) return null;
  const last = html.lastIndexOf("<p>");
  const article =
    last !== -1 && WORDPRESS_FOOTER.test(html.slice(last)) ? html.slice(0, last) : html;
  const text = plain(article);
  if (!text) return MEDIA.test(article) ? null : "empty";
  if (text.length > CUT_TEXT) return null;

  if (ELLIPSIS.test(text)) return "cut";
  // Only a link at the very end leads to the rest.
  const start = article.lastIndexOf("<a ");
  if (start !== -1) {
    const [link = "", after = ""] = article.slice(start).split("</a>");
    if (READ_MORE.test(plain(link)) && !/[\p{L}\p{N}]/u.test(plain(after))) return "cut";
  }

  return text.length < SHORT_TEXT && !WHOLE.test(article) ? "short" : null;
};
