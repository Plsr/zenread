import assert from "node:assert/strict";
import { test } from "node:test";
import { tokenFrom } from "./appPasswords.ts";

test("a password works however it is typed", () => {
  assert.equal(tokenFrom("ABCD efgh"), tokenFrom("abcd-efgh"));
  assert.notEqual(tokenFrom("abcd-efgh"), tokenFrom("abcd-efgj"));
});
