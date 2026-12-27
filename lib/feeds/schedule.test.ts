import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, retryDelay } from "./schedule.ts";

test("failing feeds are tried less and less often", () => {
  assert.deepEqual([1, 2, 3, 9].map((n) => retryDelay(n) / HOUR), [1, 2, 4, 24]);
  assert.equal(retryDelay(1, "7200"), 2 * HOUR);
  assert.equal(retryDelay(1, "60"), HOUR);
  assert.equal(retryDelay(1, "99999999"), 24 * HOUR);
  assert.equal(retryDelay(1, "nonsense"), HOUR);
  assert.ok(Math.abs(retryDelay(1, new Date(Date.now() + 3 * HOUR).toUTCString()) - 3 * HOUR) < 2000);
});
