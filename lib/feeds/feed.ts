import { decode, escape } from "he";
import { DomHandler, DomUtils, Parser } from "htmlparser2";
import type { Response } from "../web/fetchUrl.ts";
import { UserError } from "../errors.ts";
import { htmlToText } from "./sanitize.ts";

export type Item = {
  id: string; // as given by the feed, may be empty
  title: string; // plain text, may be empty
  link: string; // absolute http(s) URL or empty
  date: Date | null;
  summary: string; // unsafe HTML
  content: string; // unsafe HTML, the summary if there is nothing longer
};

export type Feed = {
  url: string;
  siteUrl: string; // the website it belongs to
  title: string;
  etag: string | null;
  lastModified: string | null;
  items: Item[];
};

type Element = ReturnType<typeof DomUtils.getElementsByTagName>[number];
const isElement = (node: Element["children"][number]): node is Element => "attribs" in node;

// These keep a hostile feed from blocking the server: the parser slows down
// quadratically with depth, and an empty item takes only seven bytes.
const MAX_DEPTH = 500;
const MAX_ELEMENTS = 200_000;
const MAX_ITEMS = 500;

const decoderFor = (label?: string) => {
  try {
    return label ? new TextDecoder(label) : null;
  } catch {
    return null; // unknown character set
  }
};

// By byte order mark, then Content-Type, then what the document itself says.
export const decodeBody = ({ body, headers }: Response) => {
  const bom =
    body[0] === 0xfe && body[1] === 0xff ? "utf-16be"
    : body[0] === 0xff && body[1] === 0xfe ? "utf-16le"
    : body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf ? "utf-8"
    : undefined;
  const header = headers["content-type"]?.match(/charset\s*=\s*["']?([^\s"';]+)/i);
  const declared = body
    .toString("latin1", 0, 1024)
    .match(/<\?xml[^>]*?\sencoding\s*=\s*["']([^"']+)|<meta[^>]*?charset\s*=\s*["']?([^\s"'/>]+)/i);
  // A declaration we can read as single bytes is not in UTF-16.
  const inDocument = (declared?.[1] ?? declared?.[2])?.replace(/^utf-16.*/i, "utf-8");

  const decoder =
    decoderFor(bom) ??
    decoderFor(header?.[1]) ??
    decoderFor(inDocument) ??
    new TextDecoder();
  // Postgres refuses NUL. References such as &#0; are decoded to U+FFFD.
  return decoder.decode(body).replaceAll("\0", "");
};

class LimitedHandler extends DomHandler {
  elements = 0;

  onopentag(name: string, attribs: Record<string, string>) {
    if (this.tagStack.length > MAX_DEPTH || ++this.elements > MAX_ELEMENTS) {
      throw new UserError("This feed is too complex to load");
    }
    super.onopentag(name, attribs);
  }
}

const parseXml = (xml: string) => {
  const handler = new LimitedHandler(undefined, { xmlMode: true });
  new Parser(handler, { xmlMode: true }).end(xml);
  return handler.root.children.filter(isElement);
};

const children = (parent: Element, name: string) =>
  DomUtils.getElementsByTagName(name, parent.children, false);

// The text of the first of these elements that has any.
const text = (parent: Element, ...names: string[]) => {
  for (const name of names) {
    const [element] = children(parent, name);
    const value = element && DomUtils.textContent(element).trim();
    if (value) return value;
  }
  return "";
};

// Atom text is plain unless it has a type. Many feeds forget the type, so
// markup counts as one.
const isPlain = ({ name, attribs: { type } }: Element, value: string) =>
  (name === "content" || name === "summary") &&
  (type ? /^text(\/plain)?$/i.test(type) : !/<\/[a-z]|<(p|br|img)\b/i.test(value));

// HTML is normally escaped, but Atom allows XHTML elements directly.
const html = (parent: Element, ...names: string[]) => {
  for (const name of names) {
    const [element] = children(parent, name);
    if (!element) continue;
    if (element.children.some(isElement)) {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- instead of one more package
      return DomUtils.getInnerHTML(element).trim();
    }
    const value = DomUtils.textContent(element).trim();
    if (value) return isPlain(element, value) ? escape(value) : value;
  }
  return "";
};

const title = (parent: Element) => {
  const value = text(parent, "title").slice(0, 1_000).toWellFormed();
  return children(parent, "title")[0]?.attribs.type === "html"
    ? htmlToText(value)
    : decode(value).trim();
};

const link = (item: Element, feedUrl: string) => {
  // Atom: a missing rel means alternate.
  const alternate = children(item, "link").find(
    ({ attribs }) => attribs.href && (attribs.rel ?? "alternate") === "alternate"
  );
  // RSS: a guid is the article's address unless it says otherwise.
  const guid = children(item, "guid")[0];
  const permalink =
    guid?.attribs.isPermaLink !== "false" ? text(item, "guid") : "";
  const href =
    alternate?.attribs.href ||
    text(item, "link") ||
    (/^https?:/i.test(permalink) ? permalink : "");
  const url = href ? URL.parse(href, feedUrl) : null;

  return url && /^https?:$/.test(url.protocol) ? url.href : "";
};

const date = (item: Element) => {
  const value = new Date(text(item, "pubDate", "published", "updated", "dc:date"));
  const year = value.getUTCFullYear();
  // Also drops placeholders such as year 1, and years Postgres cannot store.
  return year >= 1900 && year < 10_000 ? value : null;
};

// Some feeds list the oldest article first, so this goes by date and keeps the
// order. An article without a date counts as old as the one before it, or as
// the first dated one if there is none before.
const newest = (items: Element[]) => {
  if (items.length <= MAX_ITEMS) return items;

  const dates = items.map((item) => date(item)?.getTime());
  let last = dates.find((time) => time !== undefined) ?? 0;
  const dated = items.map((item, i) => ({ item, time: (last = dates[i] ?? last) }));
  const kept = new Set(dated.toSorted((a, b) => b.time - a.time).slice(0, MAX_ITEMS));
  return dated.filter((entry) => kept.has(entry)).map(({ item }) => item);
};

const statusReason = (status: number) => {
  if (status === 401 || status === 403) return "The server does not let zenread read this feed";
  if (status === 404 || status === 410) return "There is no feed at this address";
  if (status === 429) return "The server asks to be contacted less often";
  if (status >= 500) return "The server has a problem";
  return "The server responded with an error";
};

// RSS 0.9x and 2.0, RSS 1.0 (RDF) and Atom, whatever the content type says:
// many feeds are served as text/html or text/plain.
export const parseFeed = (response: Response): Feed => {
  if (response.status < 200 || response.status >= 300) {
    throw new UserError(`${statusReason(response.status)} (${response.status})`);
  }

  const root = parseXml(decodeBody(response)).find(({ name }) =>
    ["rss", "rdf:RDF", "feed"].includes(name)
  );
  // Atom has no channel: the feed itself holds the title and the entries.
  const channel = root?.name === "feed" ? root : root && children(root, "channel")[0];

  if (!root || !channel) {
    throw new UserError("This URL is not an RSS or Atom feed");
  }

  // RDF puts its items next to the channel instead of inside.
  const items = [
    ...children(channel, root.name === "feed" ? "entry" : "item"),
    ...children(root, "item"),
  ];

  return {
    url: response.url,
    siteUrl: link(channel, response.url) || new URL("/", response.url).href,
    title: title(channel),
    etag: response.headers.etag ?? null,
    lastModified: response.headers["last-modified"] ?? null,
    items: newest(items).map((item) => ({
      id: text(item, "guid", "id") || item.attribs["rdf:about"] || "",
      title: title(item),
      link: link(item, response.url),
      date: date(item),
      summary: html(item, "description", "summary"),
      content: html(item, "content:encoded", "content", "description", "summary"),
    })),
  };
};
