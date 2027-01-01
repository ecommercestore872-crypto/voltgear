import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MIN_SEO_COLLECTION_PRODUCTS,
  SEO_COLLECTIONS,
  filterSeoCollectionProducts,
  findSeoCollection,
  liveSeoCollections,
} from "./seo-collections";
import { spokenPriceFaqs, spokenPriceSentence } from "./seo-rules";

const p = (name: string, category: string, price: number, stockStatus = "in-stock") => ({
  name,
  category,
  price,
  stockStatus,
});

const earbuds = [
  p("Buds Pro 3", "earbuds", 1800),
  p("KW-01 Wireless Gaming Earbuds", "earbuds", 1800),
  p("REBORN Gaming Earbuds", "earbuds", 2800),
  p("Firefly", "earbuds", 2899),
  p("Z3 Pro", "earbuds", 3499),
  p("ZORO Arcade Gaming Earbuds", "earbuds", 3699),
  p("MONSTER Gaming Headphones", "earbuds", 4499),
  p("RAYZ Gaming Earbuds", "earbuds", 3199, "out-of-stock"),
  p("Free Sample", "earbuds", 0),
];

describe("filterSeoCollectionProducts", () => {
  it("keeps in-stock earbuds at or under Rs 3,000, cheapest first", () => {
    const def = findSeoCollection("earbuds-under-3000")!;
    const names = filterSeoCollectionProducts(def, earbuds).map((x) => x.name);
    assert.deepEqual(names, ["Buds Pro 3", "KW-01 Wireless Gaming Earbuds", "REBORN Gaming Earbuds", "Firefly"]);
  });

  it("gaming earbuds: name must say gaming, headphones and out-of-stock are left out", () => {
    const def = findSeoCollection("gaming-earbuds")!;
    const names = filterSeoCollectionProducts(def, earbuds).map((x) => x.name);
    assert.deepEqual(names, [
      "KW-01 Wireless Gaming Earbuds",
      "REBORN Gaming Earbuds",
      "ZORO Arcade Gaming Earbuds",
    ]);
  });

  it("magnetic power banks: matches magnetic, MagSafe and snap-on names in power banks only", () => {
    const def = findSeoCollection("magnetic-power-banks")!;
    const list = [
      p("KINYO Magnetic Wireless Power Bank", "power-bank", 3000),
      p("ROMOSS WSC10 Snap-On Power Bank", "power-bank", 4999),
      p("MagSafe Mini", "power-bank", 3500),
      p("ROMOSS PHC10 3-Cable Power Bank", "power-bank", 3499),
      p("Magnetic Charger for Apple Watch", "charger", 1999),
    ];
    assert.deepEqual(
      filterSeoCollectionProducts(def, list).map((x) => x.name),
      ["KINYO Magnetic Wireless Power Bank", "MagSafe Mini", "ROMOSS WSC10 Snap-On Power Bank"],
    );
  });
});

describe("liveSeoCollections", () => {
  it(`needs at least ${MIN_SEO_COLLECTION_PRODUCTS} matching products`, () => {
    const live = liveSeoCollections(earbuds).map((c) => c.slug);
    assert.deepEqual(live, ["earbuds-under-3000"]);
  });

  it("drops a collection that would repeat nearly the whole category", () => {
    const cheap = [1500, 1800, 1900, 2000, 2500].map((n, i) => p(`Buds ${i}`, "earbuds", n));
    // 5 of 5 earbuds are under Rs 3,000: same list as the category page.
    assert.deepEqual(liveSeoCollections(cheap), []);
    const mixed = [...cheap, p("Pro A", "earbuds", 3500), p("Pro B", "earbuds", 3900)];
    // 5 of 7 is a real subset.
    assert.deepEqual(liveSeoCollections(mixed).map((c) => c.slug), ["earbuds-under-3000"]);
  });

  it("leaves out headsets, neckbands and wired earphones", () => {
    const def = findSeoCollection("gaming-earbuds")!;
    const list = [
      p("Gaming Headset Pro", "earbuds", 2500),
      p("Gaming Neckband", "earbuds", 2500),
      p("Wired Gaming Earphones", "earbuds", 900),
      p("Gaming Earbuds X", "earbuds", 2500),
    ];
    assert.deepEqual(filterSeoCollectionProducts(def, list).map((x) => x.name), ["Gaming Earbuds X"]);
  });

  it("can be limited to one category", () => {
    assert.deepEqual(liveSeoCollections(earbuds, "power-bank"), []);
  });
});

describe("SEO_COLLECTIONS", () => {
  it("has unique slugs and absolute titles under 65 characters", () => {
    const slugs = SEO_COLLECTIONS.map((c) => c.slug);
    assert.equal(new Set(slugs).size, slugs.length);
    for (const c of SEO_COLLECTIONS) {
      assert.ok(c.title.length <= 65, c.title);
      assert.match(c.title, /Buy n Try$/);
    }
  });
});

describe("spoken price helpers", () => {
  const facts = { count: 5, min: 3000, max: 4999 };
  it("keep the phrase as written", () => {
    assert.equal(
      spokenPriceSentence("magnetic power banks for iPhone", facts, { enabled: true, maxAmount: 15000 }),
      "Prices of magnetic power banks for iPhone in Pakistan at Buy n Try start from Rs 3,000 and go up to Rs 4,999, with 5 models in stock and cash on delivery.",
    );
    const faqs = spokenPriceFaqs("gaming earbuds", facts, { enabled: true });
    assert.equal(faqs[0].question, "What is the price of gaming earbuds in Pakistan?");
    assert.equal(faqs[1].question, "Can I order gaming earbuds with cash on delivery?");
  });
});
