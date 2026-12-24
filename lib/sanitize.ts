import { decode } from "he";
import sanitizeHtml from "sanitize-html";

// Elements whose text is not part of the article.
const nonTextTags = [
  "script", "style", "textarea", "option", "xmp", "button", "svg", "title",
];

const videoHosts = [
  "www.youtube.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
];

// For anything a feed or web page provides. Links and media become absolute.
export const sanitizeArticle = (html: string, baseUrl: string) => {
  const absolute = (tagName: string, attribs: sanitizeHtml.Attributes) => {
    for (const name of ["href", "src", "poster"]) {
      if (!(name in attribs)) continue;
      const url = URL.parse(attribs[name], baseUrl);
      if (url) attribs[name] = url.href;
      else delete attribs[name];
    }
    // Without controls a video cannot be started.
    if (tagName === "video" || tagName === "audio") attribs.controls = "";
    if (tagName === "iframe") {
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
      "*": ["dir", "lang", "title"],
      a: ["href"],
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

export const htmlToText = (html: string) =>
  decode(
    sanitizeHtml(html.replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, " $&"), {
      allowedTags: [],
      nonTextTags,
    })
  ).trim();
