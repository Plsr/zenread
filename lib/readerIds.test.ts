import assert from "node:assert/strict";
import { test } from "node:test";
import { parseItemId, RequestError } from "./readerIds.ts";

test("item ids: long ones are hexadecimal, short ones decimal", () => {
  assert.equal(parseItemId("tag:google.com,2005:reader/item/0000000000000010"), 16);
  assert.equal(parseItemId("10"), 10);
  for (const bad of ["", "-1", "0x10", "1e3", "abc", "tag:google.com,2005:reader/item/"]) {
    assert.throws(() => parseItemId(bad), RequestError);
  }
});
