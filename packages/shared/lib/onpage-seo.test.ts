import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cityMetaDescription,
  cleanFaq,
  guideParagraphs,
  productKeySpec,
  productSeoDescription,
  productSeoTitle,
  resolveCategorySeo,
} from "./onpage-seo";

describe("productSeoTitle length and productSeoDescription", () => {
  it("shortens a very long product name at a word boundary", () => {
    const title = productSeoTitle({
      name: "Bumblebee N.B.E 2 B 127 10000mAh Power Bank 22.5W Fast Charging Type-C Unique Robot Design",
    });
    assert.ok(title.length <= 66, title);
    assert.ok(title.endsWith(" Price in Pakistan | Buy n Try"));
    assert.ok(title.startsWith("Bumblebee N.B.E 2 B 127"));
  });
  it("builds a 155 character description with price intent and COD", () => {
    const d = productSeoDescription({
      name: "Buds Pro 16",
      shortDescription: "Turn distractions down and keep your voice clearer. Deep-bass sound and touch controls in an affordable TWS package.",
    });
    assert.ok(d.length <= 155, d);
    assert.ok(d.startsWith("Buds Pro 16 price in Pakistan."));
    assert.match(d, /cash on delivery/i);
  });
  it("works without a short description and never ends mid-word", () => {
    const d = productSeoDescription({ name: "Mic" });
    assert.equal(d, "Mic price in Pakistan. See details, specifications and the listed price. Cash on delivery at Buy n Try.");
    const long = productSeoDescription({ name: "X", shortDescription: "word ".repeat(80) });
    assert.ok(long.length <= 155);
    assert.doesNotMatch(long, /wor$/);
  });
});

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
