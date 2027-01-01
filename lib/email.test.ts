import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEmail } from "./email.ts";

test("returns the address in lower case", () => {
  assert.equal(parseEmail("Ada+News@Example.com"), "ada+news@example.com");
});

test("refuses everything but one plain address", () => {
  const long = `${"a".repeat(250)}@x.com`;
  for (const text of ["", "ada", "ada@example", "a@x.com,b@x.com", "a(1)@x.com", "A <a@x.com>", long]) {
    assert.throws(() => parseEmail(text), /Invalid email address/, text);
  }
});
