import assert from "node:assert/strict";
import test from "node:test";

import { orderAgeDays, orderAgeLabel, orderDateRangeStart, parseOrderDateRange,
  customRangeBounds,
} from "./order-date-filter";

// 2026-12-10 01:00 Pakistan time = 2026-12-09 20:00 UTC
const now = new Date("2026-12-09T20:00:00Z");

test("range start is Pakistan midnight", () => {
  assert.equal(orderDateRangeStart("2", now), "2026-12-08T19:00:00.000Z"); // Dec 9 00:00 PKT
  assert.equal(orderDateRangeStart("7", now), "2026-12-03T19:00:00.000Z"); // Dec 4 00:00 PKT
  assert.equal(orderDateRangeStart("all", now), null);
});

test("age uses Pakistan days, not UTC", () => {
  assert.equal(orderAgeDays("2026-12-09T19:30:00Z", now), 0); // Dec 10 00:30 PKT
  assert.equal(orderAgeDays("2026-12-09T18:30:00Z", now), 1); // Dec 9 23:30 PKT
  assert.equal(orderAgeDays("2026-12-07T10:00:00Z", now), 3);
  assert.deepEqual([0, 1, 3].map(orderAgeLabel), ["Today", "Yesterday", "3 days old"]);
});

test("bad value falls back", () => {
  assert.equal(parseOrderDateRange("99", "2"), "2");
  assert.equal(parseOrderDateRange("14", "2"), "14");
});

test("customRangeBounds covers whole Pakistan days, end day included", () => {
  assert.deepEqual(customRangeBounds("2026-12-10", "2026-12-10"), {
    since: "2026-12-09T19:00:00.000Z",
    until: "2026-12-10T19:00:00.000Z",
});
  assert.equal(customRangeBounds("2026-12-01", "2026-12-10").until, "2026-12-10T19:00:00.000Z");
});

test("customRangeBounds accepts a single bound and swaps a reversed range", () => {
  assert.deepEqual(customRangeBounds("2026-12-10", null), { since: "2026-12-09T19:00:00.000Z", until: null });
  assert.deepEqual(customRangeBounds(null, "2026-12-10"), { since: null, until: "2026-12-10T19:00:00.000Z" });
  assert.deepEqual(customRangeBounds("2026-12-10", "2026-12-01"), customRangeBounds("2026-12-01", "2026-12-10"));
});

test("customRangeBounds ignores bad dates", () => {
  assert.deepEqual(customRangeBounds("2026-13-40", "nope"), { since: null, until: null });
  assert.deepEqual(customRangeBounds(undefined, ""), { since: null, until: null });
});
