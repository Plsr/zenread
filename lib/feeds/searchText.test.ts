import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_SEARCH_TEXT, searchText } from "./searchText.ts";

test("keeps the words and drops the markup", () => {
  assert.equal(
    searchText(
      `<p title="x">Caf&eacute; <b>w</b>ord</p><p>next\0</p><script>var hidden</script><!-- hidden --><style>hidden</style>1 < 2 &lt;video>`
    ),
    "Café word next 1 < 2 <video>"
  );
});

test("cuts long texts without splitting a character", () => {
  const text = searchText("a" + "😀".repeat(MAX_SEARCH_TEXT));
  assert.equal(text.length, MAX_SEARCH_TEXT - 1);
  assert.ok(text.isWellFormed());
});

test("stays fast on hostile markup", () => {
  const start = performance.now();
  for (const part of ["<b>", "<", "<!--", "<script>", "<script", "<a ", "&", "<style></styl"]) {
    searchText(part.repeat(1_000_000 / part.length));
  }
  assert.ok(performance.now() - start < 5_000);
});
