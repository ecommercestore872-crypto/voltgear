import { DELIVERY_TIME_TEXT } from "./site-config";
import { SHOPPER_BRAND } from "./brand";
import { publicSiteUrl } from "./deploy-rules";

export const CANONICAL_PUBLIC_ORIGIN = "https://buyntryy.com";

/**
 * Pakistan search intent per category hub.
 * Keep natural language — no keyword stuffing in visible copy.
 */
const CATEGORY_SEARCH_TERMS: Record<string, string[]> = {
  earbuds: [
    "airbuds",
    "true wireless earbuds",
    "noise cancelling bluetooth earphones",
    "best wireless earbuds for running that don't fall out",
    "gaming earbuds with low latency mic",
    "transparent case wireless earbuds",
    "earbuds COD Pakistan",
  ],
  smartwatch: [
    "Bluetooth calling smartwatch",
    "Fitness tracker watch",
    "smartwatch with blood pressure monitor and calling",
    "waterproof smartwatch for swimming",
    "best android smartwatch for fitness",
    "smartwatch Pakistan",
  ],
  "power-bank": [
    "Fast charging power bank",
    "Magnetic portable charger",
    "20000mAh power bank 65w for laptop and phone",
    "magsafe wireless power bank for iPhone 15",
    "mini pocket power bank type-c",
    "power bank Pakistan COD",
  ],
  charger: [
    "fast charger",
    "GaN charger",
    "65W charger",
    "USB-C charger",
    "adapters",
    "charger Pakistan",
  ],
  "ring-light": [
    "LED ring light with stand",
    "Content creator lighting kit",
    "18 inch dimmable ring light with tripod for makeup",
    "clip-on selfie ring light for phone cases",
    "desktop ring light for zoom meetings",
    "ring light Pakistan",
  ],
  "selfie-stick": [
    "selfie stick",
    "bluetooth selfie stick",
    "selfie stick Pakistan",
  ],
  tripod: [
    "tripod",
    "Mobile tripod stand",
    "camera tripod",
    "Flexible camera mount",
    "overhead video tripod stand for flat lay recording",
    "flexible octopus tripod for vlogging on the go",
    "heavy duty 60-inch aluminum phone tripod",
    "tripod Pakistan",
  ],
  microphones: [
    "Wireless collar mic",
    "USB streaming microphone",
    "dual wireless lavalier microphone for iPhone Type-C",
    "plug and play podcast mic with noise reduction",
    "vlogging mic for mobile phone outdoors",
    "wireless mic Pakistan",
  ],
  accessories: [
    "stylus pen Pakistan",
    "stylus pen",
    "universal stylus",
    "accessories",
  ],
};

const CATEGORY_HUB_BLURBS: Record<string, string> = {
  earbuds:
    "Shop wireless earbuds and airbuds in Pakistan at Buy n Try (buyntryy.com). Compare designs, prices and features, with cash on delivery available at checkout.",
  smartwatch:
    "Browse smartwatches in Pakistan at Buy n Try (buyntryy.com). Compare current product details and prices, with cash on delivery available at checkout.",
  "power-bank":
    "Find power banks in Pakistan at Buy n Try (buyntryy.com). Compare capacities, product details and prices, with cash on delivery available at checkout.",
  charger:
    "Browse chargers and adapters in Pakistan at Buy n Try (buyntryy.com). Compare available connections, charging features and prices before you order.",
  "ring-light":
    "Shop ring lights in Pakistan at Buy n Try (buyntryy.com). Compare sizes, lighting features and current prices for creator setups and everyday use.",
  "selfie-stick":
    "Browse selfie sticks in Pakistan at Buy n Try (buyntryy.com). Compare available lengths, remotes, tripod modes and current prices before you order.",
  tripod:
    "Shop phone and camera tripods in Pakistan at Buy n Try (buyntryy.com). Compare available stands, mounting options and current product prices.",
  microphones:
    "Shop microphones in Pakistan at Buy n Try (buyntryy.com). Compare available connections, recording features and prices for creator audio setups.",
  accessories:
    "Shop stylus pens and tech accessories in Pakistan at Buy n Try (buyntryy.com). Check device compatibility and current product prices before you order.",
};

export const CATEGORY_FAQS: Record<string, { question: string; answer: string }[]> = {
  earbuds: [
    { question: "How to fix one earbud not pairing", answer: "Ensure both earbuds are fully charged, place them back in the case, hold the reset button for 10 seconds, and repair via Bluetooth." },
    { question: "Differences between ANC and ENC in earbuds", answer: "ANC (Active Noise Cancellation) blocks outside sounds for the listener, while ENC (Environmental Noise Cancellation) filters out background noise for the person you are calling." }
  ],
  smartwatch: [
    { question: "How to connect a bluetooth smartwatch to iPhone", answer: "Download the companion app from the App Store, turn on Bluetooth on your iPhone, open the app, and follow the setup wizard to pair the device." },
    { question: "Which smartwatches have the best battery life?", answer: "AMOLED smartwatches typically offer 7-10 days of battery life, while more basic LCD fitness trackers can last up to 14 days on a single charge." }
  ],
  "power-bank": [
    { question: "How many times can a 10000mah power bank charge an iPhone?", answer: "A 10000mAh power bank can typically charge a standard iPhone about 2 to 2.5 times from 0 to 100%." },
    { question: "Can I take a 20000mah power bank on a plane?", answer: "Yes, 20000mAh power banks are roughly 74Wh, which is well below the 100Wh limit set by most airlines for carry-on luggage." }
  ],
  "ring-light": [
    { question: "What size ring light is best for TikTok videos?", answer: "A 12-inch to 18-inch ring light is ideal for TikTok videos. 18-inch models provide full-body lighting, while 12-inch is perfect for close-up seated videos." },
    { question: "How to setup a ring light to avoid glasses glare", answer: "Position the ring light slightly above your head level and angle it downward at a 45-degree angle to bounce the light away from your glasses." }
  ],
  microphones: [
    { question: "How to record clear audio on phone outdoors", answer: "Use a wireless lavalier microphone with a furry wind muff (deadcat) to block wind noise, and clip it close to your mouth." },
    { question: "Do I need an adapter for a wireless lavalier mic?", answer: "It depends on your phone. Newer iPhones and Androids use Type-C, so you must select a Type-C receiver. Older iPhones require an Apple Lightning receiver or adapter." }
  ],
  tripod: [
    { question: "Best tripod stand for shooting top-down videos", answer: "You need an overhead tripod stand with a boom arm or a flat-lay extension arm to shoot straight down without getting the legs in the shot." },
    { question: "How to stabilize a tall tripod outdoors", answer: "Hang a heavy bag or sandbags from the center column hook, and spread the tripod legs wider for maximum ground stability." }
  ],
};

/** Spellings people type when searching for this store. */
export function brandSearchAliases(): string[] {
  const names = [
    SHOPPER_BRAND.spokenName,
    "buy n try",
    "buyntry",
    "buyntryy",
    "buyntryy.com",
    SHOPPER_BRAND.seal,
    "BNT store",
    "buy and try",
  ];
  return Array.from(new Set(names));
}

export function indexSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const live = publicSiteUrl(env);
  if (/localhost|127\.0\.0\.1/i.test(live)) return CANONICAL_PUBLIC_ORIGIN;
  return live.replace(/\/+$/, "");
}

export function absoluteUrl(path: string, siteUrl = indexSiteUrl()): string {
  if (/^https?:\/\//i.test(path)) return path;
  const slash = path.startsWith("/") ? path : `/${path}`;
  return `${siteUrl.replace(/\/+$/, "")}${slash}`;
}

export function categorySearchMeta(input: {
  slug: string;
  name: string;
  description?: string;
}): { title: string; description: string; keywords: string[] } {
  const terms = CATEGORY_SEARCH_TERMS[input.slug] ?? [input.name];
  const hub = CATEGORY_HUB_BLURBS[input.slug];
  const lead = (hub || input.description || input.name).trim();
  const titleCore = input.name.replace(/\s+/g, " ").trim();
  return {
    title: `${titleCore} Price in Pakistan | Buy Online COD | ${SHOPPER_BRAND.spokenName}`,
    description: lead.slice(0, 160),
    keywords: [
      ...terms,
      ...brandSearchAliases().slice(0, 6),
      "Pakistan",
      "cash on delivery",
      "COD",
    ],
  };
}

/** Visible intro on category landings — natural, under ~320 chars. */
export function categoryHubCopy(input: { slug: string; name: string }): string {
  const blurb = CATEGORY_HUB_BLURBS[input.slug];
  if (blurb) return blurb.slice(0, 320);
  return `Shop ${input.name} in Pakistan at ${SHOPPER_BRAND.spokenName} (buyntryy.com). Compare current product details, availability and prices before you order.`.slice(
    0,
    320
  );
}

const CATEGORY_RELATED_GUIDES: Record<string, { href: string; label: string }> = {
  earbuds: {
    href: "/blog/best-tws-earbuds-pakistan-2026",
    label: "TWS earbuds buying guide",
  },
  charger: {
    href: "/blog/65w-gan-charger-pakistan-guide",
    label: "65W GaN charger guide",
  },
  "power-bank": {
    href: "/blog/20000mah-power-bank-pakistan",
    label: "20,000mAh power bank guide",
  },
  smartwatch: {
    href: "/blog/amoled-calling-smartwatch-pakistan",
    label: "Calling smartwatch guide",
  },
  tripod: {
    href: "/blog/best-tripods-pakistan-guide",
    label: "Mobile & Camera Tripod Guide",
  },
  "selfie-stick": {
    href: "/blog/bluetooth-selfie-stick-pakistan",
    label: "Selfie Stick Buying Guide",
  },
  "ring-light": {
    href: "/blog/ring-light-price-pakistan",
    label: "Ring Light Size Guide",
  },
  microphones: {
    href: "/blog/wireless-microphone-pakistan-guide",
    label: "Wireless Vlogging Mic Guide",
  },
  accessories: {
    href: "/blog/stylus-pen-pakistan-guide",
    label: "Stylus Pen Buying Guide",
  },
};

/** Internal link from category hub → blog guide (helps crawl depth + topical SEO). */
export function categoryRelatedGuide(
  slug: string
): { href: string; label: string } | null {
  return CATEGORY_RELATED_GUIDES[slug] ?? null;
}

export function shopCatalogSearchMeta(): {
  title: string;
  description: string;
  keywords: string[];
} {
  return {
    title: `Shop Electronics Accessories in Pakistan | ${SHOPPER_BRAND.spokenName}`,
    description:
      "Shop wireless earbuds, power banks, smartwatches and phone accessories at Buy n Try (buyntryy.com). Prices in PKR, cash on delivery across Pakistan.",
    keywords: [
      "electronics accessories Pakistan",
      "earbuds price in Pakistan",
      "power bank price in Pakistan",
      "smart watch price in Pakistan",
      "phone accessories Pakistan",
      ...brandSearchAliases().slice(0, 6),
      "cash on delivery",
    ],
  };
}

export const SEARCH_CRAWL_DISALLOW = [
  "/admin/",
  "/api/",
  "/checkout/",
  "/cart",
  "/wishlist",
  "/compare",
  "/search",
  "/track",
  "/write-review",
  "/order/",
  "/demo/",
] as const;

/** Apex host only — www is a duplicate for Google/Bing. */
export function shouldRedirectWwwHost(host: string | null | undefined): boolean {
  const h = (host ?? "").split(":")[0].toLowerCase();
  return h === "www.buyntryy.com";
}

export function apexPublicUrl(pathname = "/", search = ""): string {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${CANONICAL_PUBLIC_ORIGIN}${path === "/" ? "/" : path.replace(/\/+$/, "")}${search}`;
}

export function storeAlternatesLanguages(canonicalPath = "/"): {
  languages: Record<string, string>;
} {
  const path = canonicalPath.startsWith("/") ? canonicalPath : `/${canonicalPath}`;
  const href = absoluteUrl(path === "/" ? "/" : path);
  return {
    languages: {
      "en-PK": href,
      "x-default": href,
    },
  };
}

export function websiteStructuredData(input: {
  siteUrl: string;
  brandName: string;
}) {
  const origin = input.siteUrl.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.brandName,
    alternateName: brandSearchAliases(),
    url: `${origin}/`,
    potentialAction: {
      "@type": "SearchAction",
      target: `${origin}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function productStructuredData(input: {
  name: string;
  description: string;
  url: string;
  image?: string;
  images?: string[];
  category?: string;
  price: number;
  currency?: string;
  inStock: boolean;
  sku?: string;
  /** Manufacturer brand; omitted from JSON-LD when unknown. */
  brand?: string;
  /** Selling store, emitted as offers.seller. */
  sellerName?: string;
  rating?: number;
  reviewCount?: number;
  shippingFee?: number;
  /** Working days from dispatch to door, as the store states it. */
  transitDays?: { min: number; max: number };
  returnDays?: number;
}) {
  const sellerName = input.sellerName || SHOPPER_BRAND.spokenName;
  const manufacturerBrand = input.brand?.trim();
  const currency = input.currency || "PKR";
  const images = (input.images?.length ? input.images : input.image ? [input.image] : []).filter(
    Boolean
  );
  const offers: Record<string, unknown> = {
    "@type": "Offer",
    url: input.url,
    price: String(input.price),
    priceCurrency: currency,
    availability: input.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@type": "Organization", name: sellerName },
  };
  if (typeof input.shippingFee === "number" && input.shippingFee >= 0) {
    offers.shippingDetails = {
      "@type": "OfferShippingDetails",
      shippingRate: {
        "@type": "MonetaryAmount",
        value: String(input.shippingFee),
        currency,
      },
      shippingDestination: {
        "@type": "DefinedRegion",
        addressCountry: "PK",
      },
      ...(input.transitDays && input.transitDays.max > 0
        ? {
            deliveryTime: {
              "@type": "ShippingDeliveryTime",
              handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
              transitTime: {
                "@type": "QuantitativeValue",
                minValue: input.transitDays.min,
                maxValue: input.transitDays.max,
                unitCode: "DAY",
              },
            },
          }
        : {}),
    };
  }
  if (input.returnDays && input.returnDays > 0) {
    offers.hasMerchantReturnPolicy = {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "PK",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: input.returnDays,
    };
  }
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${input.url}#product`,
    name: input.name,
    description: input.description,
    url: input.url,
    image: images,
    category: input.category,
    offers,
  };
  if (manufacturerBrand) data.brand = { "@type": "Brand", name: manufacturerBrand };
  if (input.sku) data.sku = input.sku;
  if (input.rating && input.reviewCount && input.reviewCount > 0) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: input.rating,
      reviewCount: input.reviewCount,
      bestRating: 5,
    };
  }
  return data as {
    "@type": string;
    brand?: { name: string };
    offers: {
      price: string;
      priceCurrency: string;
      availability: string;
    };
    sku?: string;
  } & Record<string, unknown>;
}

export function categoryStructuredData(input: {
  siteUrl: string;
  name: string;
  path: string;
  description?: string;
  items: { name: string; path: string }[];
  slug?: string;
  /** Overrides the built-in per-slug FAQs (e.g. admin-edited). */
  faqs?: { question: string; answer: string }[];
}) {
  const pageUrl = absoluteUrl(input.path, input.siteUrl);
  const faqs = input.faqs ?? ((input.slug && CATEGORY_FAQS[input.slug]) || []);
  
  return {
    collection: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: input.name,
      description: input.description,
      url: pageUrl,
      isPartOf: { "@type": "WebSite", name: SHOPPER_BRAND.spokenName, url: input.siteUrl },
    },
    itemList: {
      "@context": "https://schema.org",
      "@type": "ItemList",
      numberOfItems: input.items.length,
      itemListElement: input.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: absoluteUrl(item.path, input.siteUrl),
      })),
    },
    breadcrumb: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: input.siteUrl },
        { "@type": "ListItem", position: 2, name: "Shop", item: absoluteUrl("/products", input.siteUrl) },
        { "@type": "ListItem", position: 3, name: input.name, item: pageUrl },
      ],
    },
    faq: faqs.length > 0 ? {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map(f => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer
        }
      }))
    } : undefined,
  };
}

/** Absolute logo URL: keep external URLs, prefix site-relative paths, else the brand seal. */
export function resolveOrgLogoUrl(logo: string | null | undefined, siteUrl: string): string {
  const origin = siteUrl.replace(/\/+$/, "");
  const trimmed = logo?.trim();
  if (!trimmed) return `${origin}${SHOPPER_BRAND.sealSrc}`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${origin}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

export function organizationStructuredData(input: {
  siteUrl: string;
  brandName: string;
  logo?: string;
  phone?: string;
  email?: string;
  returnDays?: number;
  /** Official profile URLs (Instagram, Facebook, TikTok). */
  sameAs?: string[];
}) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    // OnlineStore is a schema.org Organization subtype for web-only retailers.
    "@type": "OnlineStore",
    "@id": `${input.siteUrl.replace(/\/+$/, "")}/#organization`,
    name: input.brandName,
    alternateName: brandSearchAliases(),
    url: input.siteUrl,
    logo: resolveOrgLogoUrl(input.logo, input.siteUrl),
    areaServed: [
      { "@type": "City", name: "Lahore" },
      { "@type": "City", name: "Karachi" },
      { "@type": "City", name: "Islamabad" },
      { "@type": "Country", name: "Pakistan" }
    ],
    knowsAbout: [
      "wireless earbuds",
      "power banks",
      "smartwatches",
      "phone accessories",
      "fast charging cables",
      "cash on delivery electronics Pakistan",
    ],
  };
  if (input.phone) data.telephone = input.phone;
  if (input.email) data.email = input.email;
  if (input.phone || input.email) {
    data.contactPoint = {
      "@type": "ContactPoint",
      contactType: "customer service",
      areaServed: "PK",
      ...(input.phone ? { telephone: input.phone } : {}),
      ...(input.email ? { email: input.email } : {}),
    };
  }
  if (input.sameAs?.length) data.sameAs = input.sameAs;
  if (input.returnDays && input.returnDays > 0) {
    data.hasMerchantReturnPolicy = {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "PK",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: input.returnDays,
    };
  }
  return data as { name: string; alternateName: string[]; url: string; logo: string } & Record<string, unknown>;
}

export function llmsTxt(input: {
  siteUrl: string;
  brandName: string;
  categories: { name: string; path: string }[];
  guides?: { title: string; slug: string }[];
  /** Real store settings only; every field is optional and omitted when unset. */
  settings?: {
    currency?: string;
    codEnabled?: boolean;
    maxCodAmount?: number;
    freeShippingThreshold?: number;
    shippingFee?: number;
    returnWindowDays?: number;
    warrantyMonths?: number;
    email?: string;
    phone?: string;
    whatsappNumber?: string;
    socialLinks?: { platform?: string; url?: string }[];
  };
  topProducts?: { name: string; slug: string; price: number }[];
}): string {
  const st = input.settings ?? {};
  const cur = st.currency?.trim() || "PKR";
  const positive = (n: number | undefined): n is number => typeof n === "number" && n > 0;
  const section = (title: string, rows: (string | false | undefined | null)[]) => {
    const body = rows.filter((r): r is string => Boolean(r));
    return body.length ? ["", `## ${title}`, "", ...body] : [];
  };
  const contact = [
    st.email?.trim() && `- Email: ${st.email.trim()}`,
    st.phone?.trim() && `- Phone: ${st.phone.trim()}`,
    st.whatsappNumber?.trim() && `- WhatsApp: ${st.whatsappNumber.trim()}`,
    ...(st.socialLinks ?? [])
      .filter((l) => l?.url?.trim())
      .map((l) => `- ${l.platform?.trim() || "Social"}: ${l.url!.trim()}`),
    `- Contact page: ${absoluteUrl("/contact", input.siteUrl)}`,
  ];
  const lines = [
    `# ${input.brandName}`,
    "",
    `> ${input.brandName} is an online electronics store in Pakistan.`,
    "",
    `Website: ${input.siteUrl}`,
    `Shop: ${absoluteUrl("/products", input.siteUrl)}`,
    `Sitemap: ${absoluteUrl("/sitemap.xml", input.siteUrl)}`,
    ...section(
      "Categories",
      input.categories.map((cat) => `- [${cat.name}](${absoluteUrl(cat.path, input.siteUrl)})`),
    ),
    ...section("Delivery", [
      positive(st.shippingFee) && `- Shipping fee: ${cur} ${st.shippingFee}`,
      positive(st.freeShippingThreshold) && `- Free shipping on orders over ${cur} ${st.freeShippingThreshold}`,
      "- Free delivery on any order that includes a product marked free delivery",
      `- Delivery time: ${DELIVERY_TIME_TEXT} from order to door`,
      `- Details: ${absoluteUrl("/shipping-returns", input.siteUrl)}`,
    ]),
    ...section("Payment", [
      st.codEnabled === true && "- Cash on delivery is available",
      st.codEnabled === true && positive(st.maxCodAmount) && `- Maximum COD order: ${cur} ${st.maxCodAmount}`,
      st.codEnabled === false && "- Cash on delivery is not currently offered",
    ]),
    ...section("Replacement and warranty", [
      positive(st.returnWindowDays) && `- Faulty items replaced within ${st.returnWindowDays} days of delivery`,
      "- No returns or refunds for a change of mind",
      positive(st.warrantyMonths) && `- Warranty: ${st.warrantyMonths} months`,
      `- Policy: ${absoluteUrl("/shipping-returns", input.siteUrl)}`,
      `- Warranty: ${absoluteUrl("/warranty", input.siteUrl)}`,
    ]),
    ...section("Contact", contact),
    ...section(
      "Top products",
      (input.topProducts ?? []).map(
        (p) => `- [${p.name}](${absoluteUrl(`/product/${p.slug}`, input.siteUrl)}) - ${cur} ${p.price}`,
      ),
    ),
    ...section(
      "Guides",
      (input.guides ?? []).map((g) => `- [${g.title}](${absoluteUrl(`/blog/${g.slug}`, input.siteUrl)})`),
    ),
    "",
  ];
  return lines.join("\n");
}

/** Real price spread of a category, from the products the page lists. */
export function categoryPriceFacts(
  products: { price?: number; stockStatus?: string }[],
): { count: number; min: number; max: number } | null {
  const prices = products
    .filter((p) => p.stockStatus !== "out-of-stock")
    .map((p) => Math.round(Number(p.price)))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (!prices.length) return null;
  return { count: prices.length, min: Math.min(...prices), max: Math.max(...prices) };
}

function rs(n: number): string {
  return `Rs ${n.toLocaleString("en-PK")}`;
}

/** "Earbuds & Handsfree" -> "earbuds and handsfree", for use inside a sentence. */
function spokenCategory(name: string): string {
  return name.toLowerCase().replace(/\s*&\s*/g, " and ").trim();
}

type CodSetting = boolean | { enabled: boolean; maxAmount?: number | null };

function codParts(cod: CodSetting): { enabled: boolean; cap: number | null } {
  if (typeof cod === "boolean") return { enabled: cod, cap: null };
  const cap = typeof cod.maxAmount === "number" && cod.maxAmount > 0 ? cod.maxAmount : null;
  return { enabled: cod.enabled, cap };
}

/** One answer-first sentence for the hub intro and meta description. */
export function categoryPriceSentence(
  name: string,
  facts: { count: number; min: number; max: number } | null,
  cod: CodSetting = true,
): string | null {
  return spokenPriceSentence(spokenCategory(name), facts, cod);
}

/** Same sentence for a phrase already written as it should read ("magnetic power banks for iPhone"). */
export function spokenPriceSentence(
  spoken: string,
  facts: { count: number; min: number; max: number } | null,
  cod: CodSetting = true,
): string | null {
  if (!facts) return null;
  const range = facts.min === facts.max ? `are ${rs(facts.min)}` : `start from ${rs(facts.min)} and go up to ${rs(facts.max)}`;
  const { enabled, cap } = codParts(cod);
  // Above the COD cap checkout asks for an advance, so say where cash on delivery stops.
  const codText = !enabled || (cap !== null && facts.min > cap) ? "" : cap !== null && facts.max > cap ? ` and cash on delivery up to ${rs(cap)}` : " and cash on delivery";
  return `Prices of ${spoken} in Pakistan at ${SHOPPER_BRAND.spokenName} ${range}, with ${facts.count} ${facts.count === 1 ? "model" : "models"} in stock${codText}.`;
}

/** Product page offer line: says cash on delivery only when checkout will offer it for this price. */
export function productOfferLead(
  name: string,
  price: number | null | undefined,
  cod: { enabled: boolean; maxAmount?: number | null },
): string {
  const hasPrice = typeof price === "number" && price > 0;
  const pricePart = hasPrice ? ` for Rs. ${Math.round(price).toLocaleString("en-PK")}` : "";
  const { enabled, cap } = codParts(cod);
  const codOk = enabled && (cap === null || !hasPrice || price <= cap);
  return `Buy ${name} in Pakistan${pricePart}. ${codOk ? "Cash on delivery, 4-5 working day delivery." : "4-5 working day delivery."}`;
}

/** Delivery fee a one-item order of this product pays at checkout. */
export function productShippingFee(
  price: number,
  freeShipping: boolean | undefined,
  config: { shippingFee: number; freeShippingThreshold: number },
): number {
  if (freeShipping) return 0;
  // Same rule as checkout: merchandise at or above the threshold ships free.
  if (price >= config.freeShippingThreshold) return 0;
  return config.shippingFee;
}

/** Price and buying questions people ask about a category, answered from live catalog data. */
export function categoryPriceFaqs(
  name: string,
  facts: { count: number; min: number; max: number } | null,
  cod: Exclude<CodSetting, boolean> = { enabled: true },
): { question: string; answer: string }[] {
  return spokenPriceFaqs(spokenCategory(name), facts, cod);
}

/** categoryPriceFaqs for a phrase already written as it should read. */
export function spokenPriceFaqs(
  lower: string,
  facts: { count: number; min: number; max: number } | null,
  cod: Exclude<CodSetting, boolean> = { enabled: true },
): { question: string; answer: string }[] {
  if (!facts) return [];
  const faqs = [
    {
      question: `What is the price of ${lower} in Pakistan?`,
      answer: `${spokenPriceSentence(lower, facts, cod)} Each product page shows the current price in PKR before you order.`,
    },
  ];
  // Only claim COD when the store setting says it is on.
  const { enabled, cap } = codParts(cod);
  if (enabled) {
    const capText = cap !== null ? ` on orders up to ${rs(cap)}` : "";
    const answer =
      cap !== null && facts.min > cap
        ? `Cash on delivery is for orders up to ${rs(cap)}. Every model here costs more, so checkout asks for an advance payment first. Delivery takes ${DELIVERY_TIME_TEXT}.`
        : `Yes. You can pay the rider in cash${capText}. Delivery takes ${DELIVERY_TIME_TEXT}, and the delivery charge, if any, is shown at checkout.`;
    faqs.push({ question: `Can I order ${lower} with cash on delivery?`, answer });
  }
  return faqs;
}

/** Which shared topic a FAQ question covers, so two FAQs never answer the same thing. */
export function faqTopic(question: string): "cod" | "price" | null {
  const q = question.toLowerCase();
  if (/cash on delivery|\bcod\b|pay on delivery|cash payment|pay (the rider )?in cash/.test(q)) return "cod";
  // Only questions that ask the product price itself. A wrong "price" match would drop the
  // live price answer, so anything about delivery, warranty, battery or bargaining is not price.
  if (/\b(deliver\w*|ship\w*|courier|postage|rider|warranty|battery|negotiab\w*|discount|kam)\b/.test(q)) return null;
  if (
    /\bprice of\b|\bprice list\b|^(what is|what's|what are) the prices?\b|\bprice kya\b|\bkitne (ka|ki|ke)\b|\bqeemat\b/.test(q) ||
    /\bhow much (is|are|does|do)\b[^?]*\bcosts?\b/.test(q)
  )
    return "price";
  return null;
}

/**
 * Adds generated FAQs after the existing ones, skipping any whose question or
 * topic (cash on delivery, price) an existing FAQ already covers.
 */
export function mergeFaqsByTopic<T extends { question: string }>(existing: T[], extra: T[]): T[] {
  const questions = new Set(existing.map((f) => f.question.trim().toLowerCase()));
  const topics = new Set(existing.map((f) => faqTopic(f.question)).filter(Boolean));
  const added = extra.filter((f) => {
    const topic = faqTopic(f.question);
    return !questions.has(f.question.trim().toLowerCase()) && !(topic && topics.has(topic));
  });
  return [...existing, ...added];
}
