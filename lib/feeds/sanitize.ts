import { decode } from "he";
import sanitizeHtml from "sanitize-html";

// Elements whose text is not part of the article.
const nonTextTags = [
  "script", "style", "textarea", "option", "xmp", "button", "svg", "title",
];

const videoHosts = [
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
  "player.vimeo.com",
];

// Sanitizing blocks the server, on every view. The longest article in 505 from
// long-form blogs had 570,000 characters.
export const MAX_LENGTH = 1_000_000;

// Tags and entities cost far more time than text. At this number most articles
// take 20 to 40 ms, and about 110 ms if all of it is images. The most in 1,072
// articles from long-form blogs was 18,276, for a post with highlighted code.
const MAX_MARKUP = 25_000;

const isTooLong = (html: string) => {
  if (html.length > MAX_LENGTH) return true;
  let count = 0;
  for (let i = 0; i < html.length; i++) {
    if ((html[i] === "<" || html[i] === "&") && ++count > MAX_MARKUP) return true;
  }
  return false;
};

// Equal for addresses that open the same page, whatever their fragment.
const pageOf = (url: URL) =>
  url.host.replace(/^www\./, "") +
  url.pathname.replace(/\/$/, "") +
  url.search.replace("?", "&").replace(/&utm_[^&]*/g, "");

// Footnotes: marks places in the article with `data-anchor`, and links to the
// article's own page with `data-jump`. Both hold the fragment as browsers encode
// it. The link keeps its address, for apps and for places that are not in the feed.
const markJumps = (tagName: string, attribs: sanitizeHtml.Attributes, base: URL) => {
  const name = attribs.id || (tagName === "a" && attribs.name);
  if (name) attribs["data-anchor"] = new URL(`#${name}`, base).hash;
  const url = tagName === "a" && URL.parse(attribs.href ?? "", base);
  if (url && url.hash && pageOf(url) === pageOf(base)) attribs["data-jump"] = url.hash;
};

// For anything a feed or web page provides. Links and media become absolute,
// and links open in a new tab.
// Returns null if the article is too long to show.
export const sanitizeArticle = (html: string, baseUrl: string) => {
  if (isTooLong(html)) return null;
  const base = URL.parse(baseUrl);

  const absolute = (tagName: string, attribs: sanitizeHtml.Attributes) => {
    // Only we set these, or any link could be made to scroll.
    for (const name of ["data-anchor", "data-jump"]) Reflect.deleteProperty(attribs, name);
    if (base) markJumps(tagName, attribs, base);
    for (const name of ["href", "src", "poster"]) {
      const address = attribs[name];
      if (address === undefined) continue;
      const url = URL.parse(address, baseUrl);
      if (url) attribs[name] = url.href;
      else Reflect.deleteProperty(attribs, name);
    }
    // mailto: links would leave an empty tab behind.
    if (tagName === "a" && /^https?:/.test(attribs.href ?? "")) {
      attribs.target = "_blank";
      attribs.rel = "noopener noreferrer";
    }
    // Without controls a video cannot be started.
    if (tagName === "video" || tagName === "audio") attribs.controls = "";
    if (tagName === "iframe") {
      // Old embeds use http, which the player sites redirect anyway.
      attribs.src = attribs.src?.replace(/^http:/, "https:") ?? "";
      attribs.sandbox =
        "allow-scripts allow-same-origin allow-popups allow-presentation";
      attribs.allowfullscreen = "";
    }
    return { tagName, attribs };
  };

  return sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      "img", "video", "audio", "source", "iframe", "del", "ins", "details", "summary",
    ],
    // No style, class or id: a feed must not restyle or imitate the app.
    // No srcset either: src is always there and wide enough for our column.
    allowedAttributes: {
      "*": ["dir", "lang", "title", "data-anchor"],
      a: ["data-jump", "href", { name: "target", values: ["_blank"] }, "rel"],
      img: ["src", "alt", "width", "height"],
      video: ["src", "poster", "width", "height", "controls"],
      audio: ["src", "controls"],
      source: ["src", "type"],
      iframe: ["src", "width", "height", "sandbox", "allowfullscreen"],
      ol: ["start", "reversed", "type"],
      li: ["value"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
      time: ["datetime"],
    },
    allowedSchemes: ["http", "https"],
    allowedSchemesByTag: { a: ["http", "https", "mailto"], iframe: ["https"] },
    allowedSchemesAppliedToAttributes: ["href", "src", "poster"],
    allowedIframeHostnames: videoHosts,
    nonTextTags,
    transformTags: { "*": absolute },
    exclusiveFilter: ({ tag, attribs }) =>
      (tag === "img" || tag === "iframe") && !attribs.src,
  });
};

// Tags with long attributes, except those that mark text to leave out.
const longTags = new RegExp(
  `<(?!${nonTextTags.join("|")})[a-z!][^<>]{100,}>`,
  "gi"
);

// For titles and excerpts, so it only reads the beginning. Long tags go first:
// an image with a data: URL would otherwise use up the whole beginning. The
// first slice is needed because a tag of several megabytes crashes the regex.
export const htmlToText = (html: string) =>
  decode(
    sanitizeHtml(
      html
        .slice(0, MAX_LENGTH)
        .replace(longTags, "")
        .slice(0, 2_000)
        .replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, " $&"),
      { allowedTags: [], nonTextTags }
    )
  ).trim();
