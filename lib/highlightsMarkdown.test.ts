import assert from "node:assert/strict";
import { test } from "node:test";
import { toMarkdown } from "./highlightsMarkdown.ts";

const article = {
  id: 1,
  listId: null,
  title: "On [brackets]",
  feedName: "Feed",
  date: { iso: "", label: "1 Dec 2026" },
  link: "https://site.test/a_(b)",
  highlights: [
    { id: 1, quote: "", position: 0, note: "On all of it" },
    { id: 2, quote: "One\n\ntwo", position: 5, note: "" },
    { id: 3, quote: "three", position: 9, note: "Mine" },
  ],
};

test("writes articles as Markdown", () => {
  assert.equal(
    toMarkdown([article, { ...article, title: "Plain", link: "", date: null, highlights: [] }]),
    `## [On \\[brackets\\]](https://site.test/a_%28b%29)

Feed, 1 Dec 2026

On all of it

> One
>
> two

> three

Mine

## Plain

Feed`
  );
});
