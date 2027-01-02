import { product2Href } from "@/lib/gadget-preview";

export type GadgetProductBanner = {
  id: string;
  /** Product name line above the headline. */
  eyebrow: string;
  /** Two short headline lines; the second one takes the accent colour. */
  headline: [string, string];
  subtitle: string;
  /** File prefix in public/gadget/hero (see bannerImageSrcSet). */
  image: string;
  imageAlt: string;
  href: string;
  ctaLabel: string;
  /** Headline, eyebrow and button colour, matched to the picture. */
  accent: string;
  /** Shown until the picture has loaded. */
  background: string;
};

const IMAGE_WIDTHS = { desktop: [1280, 2048], mobile: [768, 1152] } as const;

export function bannerImageSrc(
  image: string,
  kind: keyof typeof IMAGE_WIDTHS,
  width: number,
): string {
  return `/gadget/hero/${image}-${kind}-${width}.webp`;
}

export function bannerImageSrcSet(
  image: string,
  kind: keyof typeof IMAGE_WIDTHS,
): string {
  return IMAGE_WIDTHS[kind]
    .map((width) => `${bannerImageSrc(image, kind, width)} ${width}w`)
    .join(", ");
}

/** Small facts under every banner. Editable in Admin > Hero. */
export const DEFAULT_BANNER_NOTES: [string, string] = [
  "Cash on delivery",
  "Free delivery",
];

/**
 * Homepage hero banners. This copy is the default: Admin > Hero can replace
 * it (see gadget-banner-text.ts). Every line of copy comes from the product's own
 * page: no prices, ratings or sales claims, so nothing here goes stale.
 * The first banner is the one most visitors see.
 */
export const GADGET_PRODUCT_BANNERS: GadgetProductBanner[] = [
  {
    id: "banner-buds-pro-3",
    eyebrow: "Buds Pro 3 earbuds",
    headline: ["Less noise.", "More music."],
    subtitle: "ANC + ENC noise reduction and touch controls.",
    image: "buds-pro-3-scene",
    imageAlt: "Glossy black Buds Pro 3 earbuds and case on a desk by a rainy city window",
    href: product2Href(
      "buds-pro-3-wireless-earbuds-anc-enc-noise-reduction-touch-controls-transparent-charging-case-black",
    ),
    ctaLabel: "Shop Buds Pro 3",
    accent: "#6fe7ec",
    background: "linear-gradient(100deg, #02141f 40%, #0d4a50 100%)",
  },
  {
    id: "banner-optimus-prime",
    eyebrow: "Transformers power bank",
    headline: ["Roll out", "fully charged."],
    subtitle: "10,000mAh with Type-C and iPhone cables built in.",
    image: "optimus-prime-scene",
    imageAlt: "Grey Transformers Optimus Prime 10000mAh power bank in front of red and blue armour plates",
    href: product2Href(
      "transformers-optimus-prime-power-bank-10000mah-22-5w-built-in-type-c-iphone-cable",
    ),
    ctaLabel: "Shop Optimus Prime",
    accent: "#8fd0ff",
    background: "linear-gradient(100deg, #02051a 40%, #152a55 100%)",
  },
  {
    id: "banner-langsfit-m10-pro",
    eyebrow: "Langsfit M10 Pro for her",
    headline: ["Smart looks", "good on you."],
    subtitle: "One watch, two straps: metal and silicone.",
    image: "langsfit-m10-pro-scene",
    imageAlt: "Rose gold Langsfit M10 Pro ladies smartwatch worn on a woman's wrist",
    href: product2Href("langsfit-m-10-pro-smartwatch"),
    ctaLabel: "Shop M10 Pro",
    accent: "#ffc9ad",
    background: "linear-gradient(100deg, #1c0319 40%, #4a1c36 100%)",
  },
  {
    id: "banner-baseus-65w",
    eyebrow: "Baseus 65W power bank",
    headline: ["Charge your", "laptop anywhere."],
    subtitle: "20,000mAh power for your laptop and phone.",
    image: "baseus-65w",
    imageAlt: "Matte black Baseus 65W 20000mAh laptop power bank",
    href: product2Href("baseus-65w-20000mah-laptop-power-bank"),
    ctaLabel: "Shop Baseus 65W",
    accent: "#ffb84d",
    background: "linear-gradient(100deg, #3a0010 30%, #d9480f 100%)",
  },
];
