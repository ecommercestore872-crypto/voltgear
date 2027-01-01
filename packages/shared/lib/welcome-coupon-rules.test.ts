import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PromoCodeRecord } from "./db/promo-rules";
import { popupPromos } from "./welcome-coupon-rules";

const now = new Date("2026-12-27T00:00:00.000Z");

function promo(partial: Partial<PromoCodeRecord> & { code: string }): PromoCodeRecord {
  return {
    type: "percent",
    value: 10,
    firstOrderOnly: false,
    active: true,
    showPopup: true,
    startsAt: null,
    endsAt: null,
    ...partial,
  };
}

const codes = (list: PromoCodeRecord[]) => popupPromos(list, now).map((p) => p.code);

describe("popupPromos", () => {
  it("shows only codes with the popup switched on", () => {
    assert.deepEqual(codes([promo({ code: "OFF", showPopup: false }), promo({ code: "ON" })]), ["ON"]);
  });

  it("drops paused, expired and used-up codes", () => {
    assert.deepEqual(
      codes([
        promo({ code: "PAUSED", active: false }),
        promo({ code: "OLD", endsAt: "2026-12-01T00:00:00.000Z" }),
        promo({ code: "FULL", maxUsage: 100, usageCount: 100 }),
      ]),
      [],
    );
  });

  it("keeps scheduled codes so the browser can show them on time", () => {
    assert.deepEqual(codes([promo({ code: "NY", startsAt: "2027-01-01T00:00:00.000Z" })]), ["NY"]);
  });
});
