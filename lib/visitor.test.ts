import assert from "node:assert/strict";
import { test } from "node:test";
import { visitorFrom } from "./visitor.ts";

test("only the entry added by our proxy counts", () => {
  assert.equal(visitorFrom("1.1.1.1, 203.0.113.7"), "203.0.113.7");
  assert.equal(visitorFrom("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(visitorFrom(null), "unknown");
  assert.equal(visitorFrom("1.1.1.1, "), "unknown");
});

test("IPv6 is grouped by /64", () => {
  const same = ["2001:db8:0:1::1", "2001:DB8::1:a:b:c:d", "2001:0db8:0000:0001:ffff::"];
  for (const ip of same) assert.equal(visitorFrom(ip), "2001:db8:0:1::/64");
  assert.equal(visitorFrom("2001:db8:0:2::1"), "2001:db8:0:2::/64");
  assert.equal(visitorFrom("::1"), "0:0:0:0::/64");
  assert.equal(visitorFrom("fe80::1%en0"), "fe80:0:0:0::/64");
});
