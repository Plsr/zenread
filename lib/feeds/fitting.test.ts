import assert from "node:assert/strict";
import { test } from "node:test";
import { fitting } from "./fitting.ts";

test("stores what fits, and always what does not grow", () => {
  assert.deepEqual(fitting([4, 4, 4, 1], [-1, -1, -1, -1], 9), [true, true, false, true]);
  assert.deepEqual(fitting([4, 9, 3], [-1, 9, 5], 5), [true, true, true]);
  // Without any room, not even an empty article is new
  assert.deepEqual(fitting([0, 2, 3], [-1, 2, 2], -1), [false, true, false]);
});
