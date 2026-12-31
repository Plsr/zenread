import { Parser } from "htmlparser2";

// Icons are links in <head>. Parsing blocks the server, so it ends here.
const MAX_SEARCHED = 500_000;
const MAX_DEPTH = 500;
const MAX_LINKS = 50;

// Shown at 16 pixels, so three times that is sharp on every screen.
const ENOUGH = 48;
const MAX_TRIED = 3;

// Lower is better: the smallest that is sharp, then those that do not say, then
// the largest of the small ones.
const rank = (sizes: string, isSvg: boolean) => {
  if (isSvg || /\bany\b/i.test(sizes)) return ENOUGH;
  const widths = [...sizes.matchAll(/(\d{1,4})x\d/gi)].map((match) => Number(match[1]));
  if (widths.length === 0) return 10_000;
  const sharp = widths.filter((width) => width >= ENOUGH);
  return sharp.length > 0 ? Math.min(...sharp) : 20_000 - Math.max(...widths);
};

// Addresses to try for the icon of a site, best first. They may be data: URLs.
// The page may be empty, since most sites have a /favicon.ico anyway.
export const findIcons = (html: string, pageUrl: string): string[] => {
  let base: string | undefined;
  const icons: { href: string; rank: number }[] = [];
  let touchIcon: string | undefined;
  let depth = 0;

  const parser = new Parser({
    onopentag(name, { href, rel = "", sizes = "", type = "", media = "" }) {
      if (++depth > MAX_DEPTH) parser.pause(); // ends here
      if (!href) return;
      if (name === "base") base ??= href;
      if (name !== "link") return;
      const rels = rel.toLowerCase().split(/\s+/);
      // We always show icons on a light background.
      if (rels.includes("icon") && !/dark/i.test(media) && icons.length < MAX_LINKS) {
        const isSvg = /svg/i.test(type) || /\.svg([?#]|$)/i.test(href);
        icons.push({ href, rank: rank(sizes, isSvg) });
      }
      if (rels.some((rel) => rel.startsWith("apple-touch-icon"))) touchIcon ??= href;
    },
    onclosetag() {
      depth--;
    },
  });
  parser.end(html.slice(0, MAX_SEARCHED));

  const baseUrl = (base && URL.parse(base, pageUrl)?.href) || pageUrl;
  const absolute = (href: string) => {
    const address = href.trim();
    if (/^data:/i.test(address)) return address;
    const url = URL.parse(address, baseUrl);
    return url && /^https?:$/.test(url.protocol) ? url.href : null;
  };

  const found = [
    ...icons
      .sort((a, b) => a.rank - b.rank)
      .slice(0, MAX_TRIED)
      .map(({ href }) => absolute(href)),
    new URL("/favicon.ico", pageUrl).href,
    touchIcon ? absolute(touchIcon) : null,
  ];
  return [...new Set(found.filter((url) => url !== null))];
};

// The content of a data: URL, null if it is broken.
export const decodeDataUrl = (url: string) => {
  const comma = url.indexOf(",");
  if (comma < 0) return null;
  try {
    const data = decodeURIComponent(url.slice(comma + 1));
    return Buffer.from(data, /;\s*base64\s*$/i.test(url.slice(0, comma)) ? "base64" : "utf8");
  } catch {
    return null;
  }
};

// The type of an image by its content, since servers often send a wrong one, or
// a web page instead of an error. Null if it is none that browsers show.
export const imageType = (body: Buffer) => {
  const start = body.toString("latin1", 0, 12);
  if (start.startsWith("\x89PNG")) return "image/png";
  if (start.startsWith("\0\0\x01\0")) return "image/x-icon";
  if (start.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (start.startsWith("GIF8")) return "image/gif";
  if (/^RIFF[^]{4}WEBP/.test(start)) return "image/webp";
  if (start.slice(4) === "ftypavif") return "image/avif";

  const text = body.toString("utf8", 0, 4_000);
  // A web page can start with a comment, too, and have an SVG in it.
  return /^\s*<(svg|\?xml|!--|!doctype svg)/i.test(text) &&
    /<svg[\s>]/i.test(text) &&
    !/<(!doctype\s+)?html/i.test(text)
    ? "image/svg+xml"
    : null;
};
