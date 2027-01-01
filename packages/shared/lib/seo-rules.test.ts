import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  categoryPriceFacts,
  categoryPriceFaqs,
  categoryPriceSentence,
  CANONICAL_PUBLIC_ORIGIN,
  SEARCH_CRAWL_DISALLOW,
  apexPublicUrl,
  brandSearchAliases,
  categoryHubCopy,
  categoryRelatedGuide,
  categorySearchMeta,
  categoryStructuredData,
  indexSiteUrl,
  llmsTxt,
  organizationStructuredData,
  productStructuredData,
  shopCatalogSearchMeta,
  shouldRedirectWwwHost,
  storeAlternatesLanguages,
  websiteStructuredData,
  faqTopic,
  productOfferLead,
  productShippingFee,
  mergeFaqsByTopic,
} from "./seo-rules";

describe("indexSiteUrl", () => {
  it("uses buyntryy.com when the app is on localhost", () => {
    assert.equal(indexSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }), CANONICAL_PUBLIC_ORIGIN);
    assert.equal(CANONICAL_PUBLIC_ORIGIN, "https://buyntryy.com");
  });

  it("keeps a real public origin", () => {
    assert.equal(indexSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://buyntryy.com/" }), "https://buyntryy.com");
  });
});

describe("categorySearchMeta", () => {
  it("names earbuds so airbuds searches can match", () => {
    const meta = categorySearchMeta({
      slug: "earbuds",
      name: "Earbuds & Handsfree",
      description: "Immersive sound. All-day comfort.",
    });
    assert.match(meta.title, /Earbuds/i);
    assert.match(meta.title, /Pakistan/i);
    assert.match(meta.title, /Buy n Try/);
    assert.match(meta.description, /airbuds/i);
    assert.match(meta.description, /cash on delivery/i);
    assert.match(meta.description, /buyntryy\.com/);
    assert.ok(meta.keywords.includes("airbuds"));
    assert.ok(meta.keywords.includes("buyntry"));
  });

  it("covers adapters, selfie sticks, and dedicated tripod hubs", () => {
    const charger = categorySearchMeta({
      slug: "charger",
      name: "Chargers & Adapters",
    });
    assert.ok(charger.keywords.includes("adapters"));
    assert.ok(charger.keywords.includes("GaN charger"));
    assert.match(charger.title, /Adapters|Chargers/);

    const sticks = categorySearchMeta({
      slug: "selfie-stick",
      name: "Selfie Sticks",
    });
    assert.ok(sticks.keywords.includes("selfie stick"));
    assert.equal(sticks.keywords.includes("tripod"), false);

    const tripods = categorySearchMeta({
      slug: "tripod",
      name: "Tripods & Stands",
    });
    assert.ok(tripods.keywords.includes("tripod"));
    assert.ok(tripods.keywords.includes("camera tripod"));

    const accessories = categorySearchMeta({
      slug: "accessories",
      name: "Accessories",
    });
    assert.ok(accessories.keywords.includes("stylus pen"));
    assert.ok(accessories.keywords.includes("universal stylus"));
  });
});

describe("categoryHubCopy", () => {
  it("writes a Pakistan shopping intro for category landings", () => {
    const copy = categoryHubCopy({
      slug: "charger",
      name: "Chargers & Adapters",
    });
    assert.match(copy, /Pakistan/i);
    assert.match(copy, /adapter|charger/i);
    assert.match(copy, /Buy n Try|buyntryy/i);
    assert.ok(copy.length >= 80);
    assert.ok(copy.length <= 320);
  });
});

describe("brandSearchAliases", () => {
  it("lists spellings people type when looking for the store", () => {
    const aliases = brandSearchAliases();
    for (const name of ["Buy n Try", "buyntry", "buyntryy", "buy n try", "BNT"]) {
      assert.ok(aliases.includes(name), name);
    }
  });
});

describe("categoryRelatedGuide", () => {
  it("links charger and earbuds hubs to buying guides", () => {
    assert.equal(categoryRelatedGuide("charger")?.href, "/blog/65w-gan-charger-pakistan-guide");
    assert.equal(categoryRelatedGuide("earbuds")?.href, "/blog/best-tws-earbuds-pakistan-2026");
    assert.equal(categoryRelatedGuide("unknown"), null);
  });
});

describe("shopCatalogSearchMeta", () => {
  it("positions the full shop for electronics accessories in Pakistan", () => {
    const meta = shopCatalogSearchMeta();
    assert.match(meta.title, /Pakistan/i);
    assert.match(meta.title, /Buy n Try/);
    assert.match(meta.description, /cash on delivery/i);
    assert.ok(meta.keywords.includes("buyntry"));
  });
});

describe("productStructuredData", () => {
  it("emits a Product offer Google can read, without inventing a barcode", () => {
    const data = productStructuredData({
      name: "Studio Max",
      description: "Wireless earbuds",
      url: "https://buyntryy.com/product/studio-max",
      image: "https://buyntryy.com/img.webp",
      category: "earbuds",
      price: 4999,
      currency: "PKR",
      inStock: true,
      sku: "SM-1",
      brand: "Studio",
    });
    assert.equal(data["@type"], "Product");
    assert.equal(data.brand?.name, "Studio");
    assert.equal(data.offers.price, "4999");
    assert.equal(data.offers.priceCurrency, "PKR");
    assert.equal(data.offers.availability, "https://schema.org/InStock");
    assert.equal("gtin" in data, false);
    assert.equal(data.sku, "SM-1");
  });

  it("adds Pakistan shipping and returns when those store settings exist", () => {
    const data = productStructuredData({
      name: "Studio Max",
      description: "Wireless earbuds",
      url: "https://buyntryy.com/product/studio-max",
      price: 4999,
      inStock: true,
      shippingFee: 199,
      returnDays: 7,
    });
    const offers = data.offers as {
      shippingDetails?: { shippingDestination?: { addressCountry?: string } };
      hasMerchantReturnPolicy?: { merchantReturnDays?: number };
    };
    assert.equal(offers.shippingDetails?.shippingDestination?.addressCountry, "PK");
    assert.equal(offers.hasMerchantReturnPolicy?.merchantReturnDays, 7);
  });
});

describe("categoryStructuredData", () => {
  it("lists products as an ItemList on the category page", () => {
    const data = categoryStructuredData({
      siteUrl: "https://buyntryy.com",
      name: "Earbuds",
      path: "/products/earbuds",
      items: [{ name: "Studio Max", path: "/product/studio-max" }],
    });
    assert.equal(data.collection["@type"], "CollectionPage");
    assert.equal(data.itemList.numberOfItems, 1);
    assert.equal(data.itemList.itemListElement[0].url, "https://buyntryy.com/product/studio-max");
  });
});

describe("websiteStructuredData", () => {
  it("puts Buy n Try on the home URL the way Google site names expect", () => {
    const data = websiteStructuredData({
      siteUrl: "https://buyntryy.com",
      brandName: "Buy n Try",
    });
    assert.equal(data["@type"], "WebSite");
    assert.equal(data.name, "Buy n Try");
    assert.equal(data.url, "https://buyntryy.com/");
    assert.ok(data.alternateName.includes("BNT"));
    assert.ok(data.alternateName.includes("buyntryy.com"));
    assert.ok(data.alternateName.includes("buyntry"));
    assert.ok(data.alternateName.includes("buy n try"));
    assert.equal(data.potentialAction.target, "https://buyntryy.com/search?q={search_term_string}");
  });

  it("keeps Googlebot on the same crawl blocks as every other bot", () => {
    assert.ok(SEARCH_CRAWL_DISALLOW.includes("/admin/"));
    assert.ok(SEARCH_CRAWL_DISALLOW.includes("/checkout/"));
    assert.ok(SEARCH_CRAWL_DISALLOW.includes("/cart"));
    assert.ok(SEARCH_CRAWL_DISALLOW.includes("/search"));
    assert.ok(SEARCH_CRAWL_DISALLOW.includes("/track"));
    assert.equal(SEARCH_CRAWL_DISALLOW.includes("/brand/" as never), false);
  });
});

describe("shouldRedirectWwwHost", () => {
  it("forces www onto the apex host for one canonical domain", () => {
    assert.equal(shouldRedirectWwwHost("www.buyntryy.com"), true);
    assert.equal(shouldRedirectWwwHost("buyntryy.com"), false);
    assert.equal(shouldRedirectWwwHost("localhost:3000"), false);
    assert.equal(apexPublicUrl("/products/charger"), "https://buyntryy.com/products/charger");
    assert.deepEqual(storeAlternatesLanguages("/products").languages["en-PK"], "https://buyntryy.com/products");
    assert.ok(storeAlternatesLanguages("/").languages["x-default"].includes("buyntryy.com"));
  });
});

describe("organizationStructuredData", () => {
  it("names Buy n Try and buyntryy on the same store", () => {
    const data = organizationStructuredData({
      siteUrl: "https://buyntryy.com",
      brandName: "Buy n Try",
      phone: "+923090333107",
    });
    assert.equal(data.name, "Buy n Try");
    assert.ok(data.alternateName.includes("buyntryy"));
    assert.equal(data.url, "https://buyntryy.com");
  });
});

describe("llmsTxt", () => {
  const base = {
    siteUrl: "https://buyntryy.com",
    brandName: "Buy n Try",
    categories: [{ name: "Earbuds & Handsfree", path: "/products/earbuds" }],
  };

  it("lists only what the settings provide", () => {
    const text = llmsTxt({
      ...base,
      settings: {
        codEnabled: true,
        maxCodAmount: 50000,
        shippingFee: 250,
        returnWindowDays: 7,
        email: "help@example.com",
      },
      guides: [{ title: "Guide One", slug: "guide-one" }],
      topProducts: [{ name: "Mic", slug: "mic", price: 1999 }],
    });
    assert.match(text, /\[Guide One\]\(https:\/\/buyntryy\.com\/blog\/guide-one\)/);
    assert.match(text, /\/products\/earbuds/);
    assert.match(text, /Shipping fee: PKR 250/);
    assert.match(text, /Cash on delivery is available/);
    assert.match(text, /Maximum COD order: PKR 50000/);
    assert.match(text, /Faulty items replaced within 7 days of delivery/);
    assert.match(text, /Email: help@example\.com/);
    assert.match(text, /\[Mic\]\(https:\/\/buyntryy\.com\/product\/mic\) - PKR 1999/);
  });

  it("omits unset facts and never carries directives or inspect claims", () => {
    const text = llmsTxt(base);
    assert.doesNotMatch(text, /free shipping|return window|warranty: \d|cash on delivery is/i);
    assert.doesNotMatch(text, /directive|you must|inspect|before (you )?pay/i);
  });
});

describe("category price facts", () => {
  it("uses only in-stock priced products", () => {
    const facts = categoryPriceFacts([
      { price: 2999 },
      { price: 9499 },
      { price: 0 },
      { price: 50000, stockStatus: "out-of-stock" },
    ]);
    assert.deepEqual(facts, { count: 2, min: 2999, max: 9499 });
    assert.equal(categoryPriceFacts([]), null);
  });

  it("writes price answers from the real range only", () => {
    const facts = { count: 16, min: 2999, max: 9499 };
    assert.match(categoryPriceSentence("Power Banks", facts)!, /start from Rs 2,999 and go up to Rs 9,499/);
    const faqs = categoryPriceFaqs("Power Banks", facts);
    assert.equal(faqs[0].question, "What is the price of power banks in Pakistan?");
    assert.match(faqs[1].answer, /cash/);
    assert.deepEqual(categoryPriceFaqs("Power Banks", null), []);
    const noCod = categoryPriceFaqs("Power Banks", facts, { enabled: false });
    assert.equal(noCod.length, 1);
    assert.doesNotMatch(noCod[0].answer, /cash on delivery/);
    assert.match(categoryPriceFaqs("Power Banks", facts, { enabled: true, maxAmount: 50000 })[1].answer, /up to Rs 50,000/);
  });
});

describe("mergeFaqsByTopic", () => {
  const gen = [
    { question: "What is the price of power banks in Pakistan?", answer: "a" },
    { question: "Can I order power banks with cash on delivery?", answer: "b" },
  ];
  it("tags price and COD questions", () => {
    assert.equal(faqTopic("Is cash on delivery available on power banks?"), "cod");
    assert.equal(faqTopic("Is COD available?"), "cod");
    assert.equal(faqTopic("What is the price of earbuds?"), "price");
    assert.equal(faqTopic("How many mAh do I need?"), null);
  });
  it("skips a generated FAQ whose topic the admin FAQs already cover", () => {
    const admin = [{ question: "Is cash on delivery available on power banks?", answer: "x" }];
    const out = mergeFaqsByTopic(admin, gen);
    assert.deepEqual(out.map((f) => f.question), [admin[0].question, gen[0].question]);
  });
  it("keeps both generated FAQs when nothing overlaps", () => {
    const admin = [{ question: "How many mAh do I need?", answer: "x" }];
    assert.equal(mergeFaqsByTopic(admin, gen).length, 3);
  });
});

describe("category price wording", () => {
  it("reads '&' as 'and' inside sentences and questions", () => {
    const facts = { count: 2, min: 1500, max: 4499 };
    assert.match(categoryPriceSentence("Earbuds & Handsfree", facts) ?? "", /^Prices of earbuds and handsfree in Pakistan/);
    assert.equal(categoryPriceFaqs("Earbuds & Handsfree", facts)[0].question, "What is the price of earbuds and handsfree in Pakistan?");
  });
});

describe("faqTopic does not mistake other questions for price", () => {
  it("keeps battery, capacity and delivery-cost questions off the price topic", () => {
    assert.equal(faqTopic("How much battery life do these earbuds have?"), null);
    assert.equal(faqTopic("How much mAh do I need?"), null);
    assert.equal(faqTopic("Does delivery cost extra?"), null);
    assert.equal(faqTopic("What are the shipping prices?"), null);
    assert.equal(faqTopic("How much does a power bank cost?"), "price");
    assert.equal(faqTopic("Earbuds price list"), "price");
    assert.equal(faqTopic("Can I pay on delivery?"), "cod");
  });
  it("keeps the live price FAQ when an admin FAQ asks about battery", () => {
    const admin = [{ question: "How much battery life do these earbuds have?", answer: "x" }];
    const gen = [{ question: "What is the price of earbuds in Pakistan?", answer: "y" }];
    assert.equal(mergeFaqsByTopic(admin, gen).length, 2);
  });
});

describe("COD wording follows the COD cap", () => {
  const facts = { count: 3, min: 2000, max: 18000 };
  it("names the cap when the top price is above it", () => {
    assert.match(categoryPriceSentence("Smartwatches", facts, { enabled: true, maxAmount: 15000 })!, /cash on delivery up to Rs 15,000\.$/);
  });
  it("says plain cash on delivery when every price is under the cap", () => {
    assert.match(categoryPriceSentence("Smartwatches", { ...facts, max: 9000 }, { enabled: true, maxAmount: 15000 })!, /in stock and cash on delivery\.$/);
  });
  it("product offer line drops COD above the cap or when COD is off", () => {
    assert.equal(productOfferLead("Watch", 4499, { enabled: true, maxAmount: 15000 }), "Buy Watch in Pakistan for Rs. 4,499. Cash on delivery, 4-5 working day delivery.");
    assert.equal(productOfferLead("Watch", 16999, { enabled: true, maxAmount: 15000 }), "Buy Watch in Pakistan for Rs. 16,999. 4-5 working day delivery.");
    assert.equal(productOfferLead("Watch", 4499, { enabled: false }), "Buy Watch in Pakistan for Rs. 4,499. 4-5 working day delivery.");
  });
});

describe("productShippingFee", () => {
  const config = { shippingFee: 250, freeShippingThreshold: 5000 };
  it("is free for free-shipping products and for one item at or above the threshold", () => {
    assert.equal(productShippingFee(3000, true, config), 0);
    assert.equal(productShippingFee(5000, false, config), 0);
    assert.equal(productShippingFee(9499, undefined, config), 0);
  });
  it("charges the normal fee below the threshold", () => {
    assert.equal(productShippingFee(4499, false, config), 250);
    assert.equal(productShippingFee(4999, false, config), 250);
  });
});

describe("faqTopic leans away from false price matches", () => {
  it("keeps delivery, warranty, battery and bargaining questions off the price topic", () => {
    for (const q of [
      "How much does it cost to ship to Karachi?",
      "How much does it cost to deliver to Lahore?",
      "How much do the courier charges cost?",
      "Is the price negotiable?",
      "Kya price kam ho sakti hai?",
      "Do you offer warranty at this price?",
      "How much does battery replacement cost?",
    ]) assert.equal(faqTopic(q), null, q);
  });
  it("still recognises real price questions", () => {
    for (const q of ["What is the price of earbuds in Pakistan?", "What are the prices?", "Smartwatch price kya hai?", "Power bank kitne ka hai?", "How much is a 20000mAh power bank cost?"])
      assert.equal(faqTopic(q), "price", q);
  });
});

describe("COD cap edge cases", () => {
  it("says nothing about COD in the sentence when every model is above the cap", () => {
    const s = categoryPriceSentence("Laptops", { count: 2, min: 20000, max: 30000 }, { enabled: true, maxAmount: 15000 })!;
    assert.match(s, /with 2 models in stock\.$/);
    const cod = categoryPriceFaqs("Laptops", { count: 2, min: 20000, max: 30000 }, { enabled: true, maxAmount: 15000 })[1];
    assert.match(cod.answer, /advance payment/);
  });
  it("treats a price equal to the cap as COD", () => {
    assert.match(productOfferLead("Watch", 15000, { enabled: true, maxAmount: 15000 }), /Cash on delivery/);
    assert.match(categoryPriceSentence("Watches", { count: 1, min: 15000, max: 15000 }, { enabled: true, maxAmount: 15000 })!, /in stock and cash on delivery\.$/);
  });
  it("accepts a null cap and the old boolean form", () => {
    assert.match(categoryPriceSentence("Watches", { count: 1, min: 3000, max: 3000 }, { enabled: true, maxAmount: null })!, /and cash on delivery\.$/);
    assert.match(categoryPriceSentence("Watches", { count: 1, min: 3000, max: 3000 }, false)!, /in stock\.$/);
  });
});
