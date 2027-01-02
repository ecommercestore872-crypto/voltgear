import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cityMetaDescription,
  cleanFaq,
  guideParagraphs,
  productKeySpec,
  productSeoTitle,
  resolveCategorySeo,
} from "./onpage-seo";

describe("productSeoTitle", () => {
  it("uses the pattern with a real spec", () => {
    assert.equal(
      productSeoTitle({ name: "Anker Power Bank", specifications: [{ label: "Capacity", value: "20000mAh" }] }),
      "Anker Power Bank 20000mAh Price in Pakistan | Buy n Try",
    );
  });
  it("omits the spec when there is none or the name already has it", () => {
    assert.equal(productSeoTitle({ name: "Mic" }), "Mic Price in Pakistan | Buy n Try");
    assert.equal(
      productSeoTitle({ name: "Power Bank 20000mAh", specifications: [{ label: "Capacity", value: "20000 mAh" }] }),
      "Power Bank 20000mAh Price in Pakistan | Buy n Try",
    );
  });
  it("does not repeat or contradict the battery size in the name", () => {
    const title = (name: string, value: string) =>
      productSeoTitle({ name, specifications: [{ label: "Capacity", value }] });
    assert.equal(
      title("ROMOSS PHC10 3-Cable Power Bank \u2013 10000mAh", "10,000mAh (37Wh)"),
      "ROMOSS PHC10 3-Cable Power Bank 10000mAh Price in Pakistan | Buy n Try",
    );
    assert.equal(
      title("Dual-Cable Bank 20000mAh", "50,000mAh (185Wh)"),
      "Dual-Cable Bank 20000mAh Price in Pakistan | Buy n Try",
    );
  });
  it("shortens long names but keeps Price in Pakistan", () => {
    assert.equal(
      productSeoTitle({ name: "K-520 Heart-Shaped Wireless Earbuds \u2013 Stereo Bass, Bluetooth & Pink Charging Case" }),
      "K-520 Heart-Shaped Wireless Earbuds Price in Pakistan | Buy n Try",
    );
    assert.equal(
      productSeoTitle({ name: "Animal Forest 10000mAh Fast Charging Power Bank with Digital Display" }),
      "Animal Forest 10000mAh Fast Charging Power Bank with Digital Display Price in Pakistan",
    );
  });
  it("admin override wins", () => {
    assert.equal(productSeoTitle({ name: "X", seoTitle: "  Custom  " }), "Custom");
  });
  it("ignores empty or long spec values", () => {
    assert.equal(productKeySpec("X", [{ label: "Capacity", value: " " }]), undefined);
    assert.equal(productKeySpec("X", [{ label: "Battery", value: "a".repeat(40) }]), undefined);
  });
});

describe("category seo", () => {
  const fallback = { title: "T", description: "D", intro: "I", faq: [{ question: "q", answer: "a" }] };
  it("falls back when empty", () => {
    const r = resolveCategorySeo({ seoTitle: " ", faq: [{ question: "q", answer: "" }] }, fallback);
    assert.equal(r.title, "T");
    assert.equal(r.h1, undefined);
    assert.deepEqual(r.guide, []);
    assert.deepEqual(r.faq, fallback.faq);
  });
  it("uses admin values", () => {
    const r = resolveCategorySeo(
      { seoH1: "H", seoIntro: "Intro", guideText: "a\n\nb", faq: [{ question: "Q", answer: "A" }] },
      fallback,
    );
    assert.equal(r.h1, "H");
    assert.equal(r.intro, "Intro");
    assert.deepEqual(r.guide, ["a", "b"]);
    assert.deepEqual(r.faq, [{ question: "Q", answer: "A" }]);
  });
  it("cleans faq and guide", () => {
    assert.deepEqual(cleanFaq("x"), []);
    assert.deepEqual(guideParagraphs(undefined), []);
  });
});

describe("cityMetaDescription", () => {
  it("falls back and truncates", () => {
    assert.equal(cityMetaDescription("", "F"), "F");
    assert.equal(cityMetaDescription("a".repeat(200), "F").length, 160);
  });
});

import { comparisonSpecLabels, comparisonSpecValue } from "./onpage-seo";

describe("comparison specs", () => {
  const a = { specifications: [{ label: "Battery", value: "5000mAh" }, { label: "Empty", value: " " }] };
  const b = { specifications: [{ label: "battery", value: "10000mAh" }, { label: "Weight", value: "200g" }] };
  it("unions real labels case-insensitively and skips empty values", () => {
    assert.deepEqual(comparisonSpecLabels([a, b]), ["Battery", "Weight"]);
    assert.equal(comparisonSpecValue(b, "Battery"), "10000mAh");
    assert.equal(comparisonSpecValue(a, "Weight"), undefined);
  });
});
