import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ADMIN_ORDERS_PAGE_SIZE,
  adminOrderSearchPattern,
  adminOrdersRange,
  adminOrdersIsArchivedTab,
  adminOrdersStatusForTab,
  normalizeAdminOrdersPage,
  parseOrderSourceFilter,
  phoneSearchVariants,
  sanitizeAdminOrderSearchTerm,
} from "./admin-orders-rules";

describe("admin-orders-rules", () => {
  it("sanitizes search terms", () => {
    assert.equal(sanitizeAdminOrderSearchTerm("  %ab%  "), "ab");
  });

  it("builds ilike pattern when long enough", () => {
    assert.equal(adminOrderSearchPattern("a"), null);
    assert.equal(adminOrderSearchPattern("vg"), "%vg%");
  });

  it("normalizes page numbers", () => {
    assert.equal(normalizeAdminOrdersPage("2"), 2);
    assert.equal(normalizeAdminOrdersPage("0"), 1);
    assert.equal(normalizeAdminOrdersPage(undefined), 1);
  });

  it("computes supabase range", () => {
    assert.deepEqual(adminOrdersRange(1, 50), { from: 0, to: 49 });
    assert.deepEqual(adminOrdersRange(2, 50), { from: 50, to: 99 });
    assert.equal(ADMIN_ORDERS_PAGE_SIZE, 50);
  });

  it("maps tabs to status filters", () => {
    assert.equal(adminOrdersStatusForTab("all"), null);
    assert.equal(adminOrdersStatusForTab("shipped"), "shipped");
    assert.equal(adminOrdersStatusForTab("bogus"), null);
    assert.equal(adminOrdersStatusForTab("archived"), null);
    assert.equal(adminOrdersIsArchivedTab("archived"), true);
    assert.equal(adminOrdersIsArchivedTab("all"), false);
  });
});

describe("phone search", () => {
  it("matches the stored +92 number however the phone is typed", () => {
    for (const typed of ["0300-1234567", "+92 300 1234567", "923001234567", "0092 300 1234567", "03001234567"]) {
      assert.deepEqual(phoneSearchVariants(typed), ["%3001234567%"], typed);
    }
  });

  it("does not treat order numbers, names or short digits as phones", () => {
    assert.deepEqual(phoneSearchVariants("ORD-1042"), []);
    assert.deepEqual(phoneSearchVariants("Ali Khan"), []);
    assert.deepEqual(phoneSearchVariants("1042"), []);
    assert.deepEqual(phoneSearchVariants(""), []);
  });
});

describe("source filter", () => {
  it("accepts a known source and ignores anything else", () => {
    assert.equal(parseOrderSourceFilter("whatsapp"), "whatsapp");
    assert.equal(parseOrderSourceFilter("website"), "website");
    assert.equal(parseOrderSourceFilter("tv"), null);
    assert.equal(parseOrderSourceFilter(undefined), null);
  });
});
