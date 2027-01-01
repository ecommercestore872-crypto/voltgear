/**
 * Curated collection pages built from rules over the live catalog.
 *
 * Each page answers one buying search that the main category page does not
 * (price cap, use, fit). The product list comes from the catalog at request
 * time, so it never lists a product the store does not sell, and a page only
 * exists while at least MIN_SEO_COLLECTION_PRODUCTS in-stock products match.
 * A collection saved in the admin with the same slug always wins.
 */

export const MIN_SEO_COLLECTION_PRODUCTS = 4;

export type SeoCollectionProduct = {
  name: string;
  category: string;
  price?: number;
  stockStatus?: string;
};

export type SeoCollection = {
  slug: string;
  /** Category slug whose products the rule filters. */
  category: string;
  /** Short name for links and breadcrumbs. */
  name: string;
  h1: string;
  title: string;
  /** Phrase used inside sentences, written as it should read. */
  spoken: string;
  /** Highest price in PKR, inclusive. */
  maxPrice?: number;
  /** Product name must match this. */
  include?: RegExp;
  /** Product name must not match this. */
  exclude?: RegExp;
  /** Paragraphs below the price list: general buying advice, no product claims. */
  guide: string[];
  /** Extra FAQs with general answers. Price and COD answers are added from live data. */
  faqs: { question: string; answer: string }[];
};

export const SEO_COLLECTIONS: SeoCollection[] = [
  {
    slug: "earbuds-under-3000",
    category: "earbuds",
    name: "Earbuds under Rs 3,000",
    h1: "Earbuds under Rs 3,000 in Pakistan",
    title: "Earbuds Under 3000 in Pakistan: Price List | Buy n Try",
    spoken: "earbuds under 3000",
    maxPrice: 3000,
    exclude: /headphone/i,
    guide: [
      "Wireless earbuds in this price range differ mostly in battery life, call quality and the design of the charging case, so each product page lists those details.",
      "For calls, look for ENC (environmental noise cancellation) on the microphone. For games, a game mode or low-latency mode cuts the delay between what you see and what you hear. ANC at this price lowers steady background noise, such as a fan, but less than premium earbuds do.",
    ],
    faqs: [
      {
        question: "What should I check before buying earbuds under 3000?",
        answer:
          "Check the battery life with the case, whether the microphone has ENC for calls, the Bluetooth version, and whether the earbuds have a game mode if you play mobile games. Each product page lists these specs.",
      },
    ],
  },
  {
    slug: "gaming-earbuds",
    category: "earbuds",
    name: "Gaming earbuds",
    h1: "Gaming earbuds in Pakistan",
    title: "Gaming Earbuds Price in Pakistan | Buy n Try",
    spoken: "gaming earbuds",
    include: /gaming/i,
    exclude: /headphone/i,
    guide: [
      "Bluetooth earbuds always add some delay between the game and the sound. A game mode or low-latency mode lowers that delay, which matters most in shooters such as PUBG Mobile and Free Fire, where you react to footsteps and gunfire.",
      "For squad voice chat, the microphone matters as much as the sound. Look for ENC on the mic, and check battery life if you play long sessions.",
    ],
    faqs: [
      {
        question: "Are gaming earbuds good for PUBG Mobile and Free Fire?",
        answer:
          "Yes, if they have a game mode or low-latency mode. It reduces the audio delay, so footsteps and gunfire line up better with the screen. Wired earphones still have less delay than any Bluetooth earbuds.",
      },
      {
        question: "What is the difference between gaming earbuds and normal earbuds?",
        answer:
          "Gaming earbuds usually add a low-latency game mode and often a design with lights. Normal earbuds focus on music and calls. Both connect over Bluetooth, so any of them work with your phone.",
      },
    ],
  },
  {
    slug: "magnetic-power-banks",
    category: "power-bank",
    name: "Magnetic power banks",
    h1: "Magnetic power banks for iPhone in Pakistan",
    title: "Magnetic Power Bank for iPhone Price in Pakistan | Buy n Try",
    spoken: "magnetic power banks for iPhone",
    include: /magnetic|magsafe|snap-on/i,
    guide: [
      "A magnetic power bank snaps onto the back of the phone and charges it without a cable. Most iPhones from the iPhone 12 onward have the magnets built in, so check that your model supports MagSafe. Other phones need a magnetic case or a metal ring first.",
      "Magnetic charging is slower and runs warmer than a cable. For a long day away from a socket, charge through the cable port when you can.",
    ],
    faqs: [
      {
        question: "Which phones work with a magnetic power bank?",
        answer:
          "Most iPhones from the iPhone 12 onward, because they have MagSafe magnets built in. Android phones and older iPhones need a magnetic case or a metal ring stuck to the back.",
      },
      {
        question: "Is a magnetic power bank slower than a normal power bank?",
        answer:
          "Yes. Wireless magnetic charging is slower and warmer than charging through a cable. Most magnetic power banks also have a cable port for faster charging when you need it.",
      },
    ],
  },
];

export function findSeoCollection(slug: string): SeoCollection | undefined {
  return SEO_COLLECTIONS.find((c) => c.slug === slug);
}

/** In-stock products of the right category that match the rule, cheapest first. */
export function filterSeoCollectionProducts<T extends SeoCollectionProduct>(
  def: SeoCollection,
  products: T[],
): T[] {
  return products
    .filter((p) => p.category === def.category)
    .filter((p) => p.stockStatus !== "out-of-stock")
    .filter((p) => {
      const price = Number(p.price);
      if (!Number.isFinite(price) || price <= 0) return false;
      return def.maxPrice === undefined || price <= def.maxPrice;
    })
    .filter((p) => (def.include ? def.include.test(p.name) : true))
    .filter((p) => (def.exclude ? !def.exclude.test(p.name) : true))
    .sort((a, b) => Number(a.price) - Number(b.price));
}

/** Collections that have enough matching products to deserve a page. */
export function liveSeoCollections<T extends SeoCollectionProduct>(
  products: T[],
  category?: string,
): SeoCollection[] {
  return SEO_COLLECTIONS.filter((c) => (category ? c.category === category : true)).filter(
    (c) => filterSeoCollectionProducts(c, products).length >= MIN_SEO_COLLECTION_PRODUCTS,
  );
}
