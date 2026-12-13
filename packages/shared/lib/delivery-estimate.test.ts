import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deliveryEstimate } from "./delivery-estimate";

describe("deliveryEstimate", () => {
  it("counts 4 and 5 working days, skipping Sunday", () => {
    assert.equal(deliveryEstimate(Date.parse("2026-12-13T23:00:00+05:00")), "17 Dec to 18 Dec");
    assert.equal(deliveryEstimate(Date.parse("2026-12-17T10:00:00+05:00")), "22 Dec to 23 Dec");
  });
  it("uses the Pakistan date, not UTC", () => {
    assert.equal(deliveryEstimate(Date.parse("2026-12-14T01:00:00+05:00")), "18 Dec to 19 Dec");
  });
});
