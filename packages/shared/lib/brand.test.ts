import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, it } from "node:test";

import { SHOPPER_BRAND, shouldReplaceBrandName, resolveCustomerDisplayName, withoutOldStoreName } from "./brand";
import {
  DEFAULT_HOME_SECTIONS,
  HOME_SECTION_IDS,
} from "./db/home-section-rules";

describe("SHOPPER_BRAND", () => {
  it("uses Buy n Try spoken name and logo files that exist", () => {
    assert.equal(SHOPPER_BRAND.spokenName, "Buy n Try");
    assert.equal(SHOPPER_BRAND.seal, "BNT");
    for (const src of [SHOPPER_BRAND.logoSrc, SHOPPER_BRAND.logoOnDarkSrc, SHOPPER_BRAND.iconSrc]) {
      assert.ok(existsSync(new URL(`../../../apps/storefront/public${src}`, import.meta.url)), src);
    }
    assert.equal(SHOPPER_BRAND.tagline, "Buy it. Try it.");
    assert.equal(SHOPPER_BRAND.preferredWelcomeCode, "BNT10");
    assert.equal(SHOPPER_BRAND.fallbackStoreName, "Buy n Try");
  });

  it("treats leftover shop names as not a customer", () => {
    assert.equal(shouldReplaceBrandName("ECOMMERCE STORE"), true);
    assert.equal(shouldReplaceBrandName("e commerce store"), true);
    assert.equal(resolveCustomerDisplayName("ECOMMERCE STORE"), "Customer");
    assert.equal(resolveCustomerDisplayName("Ali Khan"), "Ali Khan");
  });

  it("replaces leftover Accessories Hub / VoltGear names with Buy n Try", () => {
    assert.equal(shouldReplaceBrandName("Accessories Hub"), true);
    assert.equal(shouldReplaceBrandName("VoltGear"), true);
    assert.equal(shouldReplaceBrandName(""), true);
    assert.equal(shouldReplaceBrandName("Buy n Try"), false);
  });
});

describe("DEFAULT_HOME_SECTIONS", () => {
  it("places lifestyle immediately above reviews, after shop categories", () => {
    assert.equal(HOME_SECTION_IDS[0], "categories");
    const lifestyleAt = HOME_SECTION_IDS.indexOf("lifestyle");
    const reviewsAt = HOME_SECTION_IDS.indexOf("reviews");
    assert.equal(lifestyleAt, reviewsAt - 1);
    assert.equal(
      DEFAULT_HOME_SECTIONS.find((s) => s.id === "lifestyle")?.enabled,
      true
    );
    assert.equal(DEFAULT_HOME_SECTIONS[lifestyleAt].id, "lifestyle");
  });
});

describe("withoutOldStoreName", () => {
  it("drops the former store name from the end of CMS titles only", () => {
    assert.equal(withoutOldStoreName("About Us | VoltGear"), "About Us");
    assert.equal(withoutOldStoreName("Privacy Policy"), "Privacy Policy");
    assert.equal(withoutOldStoreName("VoltGear"), "VoltGear");
    assert.equal(withoutOldStoreName(null), undefined);
  });
});
