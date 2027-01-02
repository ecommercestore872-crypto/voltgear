export const SHOPPER_BRAND = {
  spokenName: "Buy n Try",
  seal: "BNT",
  logoSrc: "/brand/buyntry-logo.svg",
  logoOnDarkSrc: "/brand/buyntry-logo-on-dark.svg",
  /** Square icon for emails and Google. PNG, because email apps do not show SVG. */
  iconSrc: "/brand/buyntry-icon-512.png",
  tagline: "Buy it. Try it.",
  preferredWelcomeCode: "BNT10",
  fallbackStoreName: "Buy n Try",
  publicOrigin: "https://buyntryy.com",
} as const;

const PLACEHOLDER_BRAND_NAMES = new Set([
  "accessories hub",
  "voltgear",
  "volt gear",
  "store",
  "ecommerce store",
  "e commerce store",
  "e-commerce store",
]);

export function shouldReplaceBrandName(name?: string | null): boolean {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return true;
  return PLACEHOLDER_BRAND_NAMES.has(trimmed.toLowerCase());
}

/** Checkout sometimes stores the shop name as the customer. Letters should not greet that. */
export function resolveCustomerDisplayName(name?: string | null): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed || shouldReplaceBrandName(trimmed)) return "Customer";
  return trimmed;
}

/** Old CMS titles end in the former store name ("About Us | VoltGear"); the layout adds the real one. */
export function withoutOldStoreName(title?: string | null): string | undefined {
  const cleaned = (title ?? "").replace(/\s*[|-]\s*volt\s?gear\s*$/i, "").trim();
  return cleaned || undefined;
}
