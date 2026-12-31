import { escape } from "he";
import { Parser } from "htmlparser2";
import { decodeBody } from "./feed.ts";
import { UserError } from "../errors.ts";

export type Subscription = {
  title: string; // may be empty
  url: string; // as written in the file, may be empty or not a URL
  folder: string[]; // names of the enclosing folders, outermost first
};

// Room for thousands of feeds, and just below what a Server Action accepts.
export const MAX_OPML_BYTES = 1_000_000;

// The parser slows down quadratically with depth. Not lower, because every
// outline without its closing tag adds a level.
const MAX_DEPTH = 1_000;

// Characters that XML cannot contain, not even escaped.
const INVALID_XML = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Surrogate}/gu;

export const parseOpml = (body: Buffer): Subscription[] => {
  if (body.length > MAX_OPML_BYTES) {
    throw new UserError("This file is too large. The limit is 1 MB");
  }

  const subscriptions: Subscription[] = [];
  const folders: (string | null)[] = []; // of the open outlines
  let isOpml = false;
  let depth = 0;

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        if (++depth > MAX_DEPTH) {
          throw new UserError("This file has too many nested folders");
        }
        if (name === "opml") isOpml = true;
        if (name !== "outline") return;

        const title = (attribs.title || attribs.text || "")
          .replace(INVALID_XML, "")
          .trim();
        const url = attribs.xmlurl?.trim() ?? "";
        const isFeed = url !== "" || /^(rss|atom)$/i.test(attribs.type ?? "");
        if (isFeed) {
          subscriptions.push({
            title,
            url,
            // Shortened, or a hostile file could fill the memory with them.
            folder: folders.filter((folder) => folder !== null).slice(0, 10),
          });
        }
        folders.push(isFeed || !title ? null : title);
      },
      onclosetag(name) {
        depth--;
        if (name === "outline") folders.pop();
      },
    },
    // Exporters disagree on case: xmlUrl, xmlURL, xmlurl.
    { xmlMode: true, lowerCaseTags: true, lowerCaseAttributeNames: true }
  );
  parser.end(decodeBody({ url: "", status: 200, movedTo: null, headers: {}, body }));

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- set by the parser
  if (!isOpml) {
    throw new UserError("This is not an OPML file");
  }
  return subscriptions;
};

// Feeds of one folder must follow each other.
export const toOpml = (
  channels: { name: string; url: string; folder?: string }[]
) => {
  const attribute = (value: string) => escape(value.replace(INVALID_XML, ""));
  const outlines = channels.map(({ name, url, folder }, i) => {
    const title = attribute(name);
    const feed = `    <outline type="rss" text="${title}" title="${title}" xmlUrl="${attribute(url)}"/>\n`;
    if (!folder) return feed;

    const label = attribute(folder);
    return [
      channels[i - 1]?.folder !== folder &&
        `    <outline text="${label}" title="${label}">\n`,
      `  ${feed}`,
      channels[i + 1]?.folder !== folder && "    </outline>\n",
    ]
      .filter(Boolean)
      .join("");
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>zenread subscriptions</title>
  </head>
  <body>
${outlines.join("")}  </body>
</opml>
`;
};
