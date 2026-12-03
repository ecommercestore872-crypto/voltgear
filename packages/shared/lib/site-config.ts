import { SHOPPER_BRAND } from "@/lib/brand";
import type { SiteSettings } from "@/lib/types";

/**
 * Single source of truth for customer-facing business configuration.
 *
 * Flow:
 *   Sanity siteSettings
 *     → getSettings() / fetchFromSanity (server)
 *     → normalizeSettings()  ← the ONLY normalization + fallback layer
 *     → useSiteConfig() / server consumers
 *     → customer-facing components
 *
 * Rule: components must NOT define their own business fallbacks.
 * Rule: missing/unverified data hides gracefully — it is never replaced
 * with an invented number or claim.
 */

export interface AnnouncementConfig {
  enabled: boolean;
  message: string | null;
  countdownEnabled: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export interface PublicSiteConfig {
  storeName: string;
  currency: string;
  freeShippingThreshold: number;
  shippingFee: number;
  codEnabled: boolean;
  maxCodAmount: number | null;
  warrantyMonths: number;
  /** Days to report a faulty item for replacement. Never a change-of-mind return window. */
  returnWindowDays: number | null;
  supportEmail: string | null;
  supportPhone: string | null;
  whatsappNumber: string | null;
  whatsappConfirmFlow: boolean;
  headerLinks: { label: string; href: string }[];
  instagramUrl: string | null;
  tiktokUrl: string | null;
  facebookUrl: string | null;
  announcement: AnnouncementConfig;
  homeBestsellersTitle: string | null;
  homeOffersTitle: string | null;
  homeCategoriesTitle: string | null;
  homeFeaturedEyebrow: string | null;
  homeFeaturedTitle: string | null;
  homeFeaturedSubtitle: string | null;
  homeFeaturedProductDescription: string | null;
  homeTrustHeadline: string | null;
  homeTrustAccent: string | null;
  topbarAccent: string | null;
  navShopAllText: string | null;
}

/**
 * Canonical operational fallbacks — used only when settings are missing.
 * Marketing claims (ratings, customer counts, urgency) and the replacement
 * window intentionally have NO fallback. Warranty is the one exception: the
 * owner confirmed a store-wide 12-month warranty, so it applies whenever the
 * admin `warrantyMonths` setting is empty. A value set in admin always wins.
 */
const FALLBACK_STORE_NAME = SHOPPER_BRAND.fallbackStoreName;
const FALLBACK_CURRENCY = "PKR";
const FALLBACK_FREE_SHIPPING_THRESHOLD = 5000;
const FALLBACK_SHIPPING_FEE = 250;
export const DEFAULT_WARRANTY_MONTHS = 12;

/** Owner-confirmed delivery promise, order to door. */
export const DELIVERY_TIME_TEXT = "4 to 5 working days";

export function normalizeSettings(
  settings: SiteSettings | null | undefined
): PublicSiteConfig {
  const socials = settings?.socialLinks ?? [];
  const socialUrl = (platforms: string[]) =>
    socials.find((s) => platforms.includes((s.platform ?? "").toLowerCase()))
      ?.url || null;

  const warrantyMonths =
    typeof settings?.warrantyMonths === "number" &&
    settings.warrantyMonths > 0
      ? settings.warrantyMonths
      : DEFAULT_WARRANTY_MONTHS;

  const returnWindowDays =
    typeof settings?.returnWindowDays === "number" &&
    settings.returnWindowDays > 0
      ? settings.returnWindowDays
      : null;

  return {
    storeName: settings?.brandName?.trim() || FALLBACK_STORE_NAME,
    currency: settings?.currency?.trim() || FALLBACK_CURRENCY,
    freeShippingThreshold:
      typeof settings?.freeShippingThreshold === "number"
        ? settings.freeShippingThreshold
        : FALLBACK_FREE_SHIPPING_THRESHOLD,
    shippingFee:
      typeof settings?.shippingFee === "number"
        ? settings.shippingFee
        : FALLBACK_SHIPPING_FEE,
    codEnabled: settings?.codEnabled !== false,
    maxCodAmount: typeof settings?.maxCodAmount === "number" && settings.maxCodAmount > 0 
      ? settings.maxCodAmount 
      : 15000, // Hardcoded default based on user request (15,000 PKR risk limit)
    warrantyMonths,
    returnWindowDays,
    supportEmail: settings?.email?.trim() || null,
    supportPhone: settings?.phone?.trim() || null,
    whatsappNumber: settings?.whatsappNumber?.trim() || null,
    whatsappConfirmFlow: settings?.whatsappConfirmFlow === true,
    headerLinks: settings?.headerLinks || [],
    instagramUrl: socialUrl(["instagram"]),
    tiktokUrl: socialUrl(["tiktok"]),
    facebookUrl: socialUrl(["facebook"]),
    announcement: {
      enabled: settings?.announcement?.enabled === true,
      message: settings?.announcement?.message?.trim() || null,
      countdownEnabled: settings?.announcement?.countdownEnabled === true,
      startsAt: settings?.announcement?.startsAt || null,
      endsAt: settings?.announcement?.endsAt || null,
    },
    homeBestsellersTitle: settings?.homeBestsellersTitle?.trim() || null,
    homeOffersTitle: settings?.homeOffersTitle?.trim() || null,
    homeCategoriesTitle: settings?.homeCategoriesTitle?.trim() || null,
    homeFeaturedEyebrow: settings?.homeFeaturedEyebrow?.trim() || null,
    homeFeaturedTitle: settings?.homeFeaturedTitle?.trim() || null,
    homeFeaturedSubtitle: settings?.homeFeaturedSubtitle?.trim() || null,
    homeFeaturedProductDescription: settings?.homeFeaturedProductDescription?.trim() || null,
    homeTrustHeadline: settings?.homeTrustHeadline?.trim() || null,
    homeTrustAccent: settings?.homeTrustAccent?.trim() || null,
    topbarAccent: settings?.topbarAccent?.trim() || null,
    navShopAllText: settings?.navShopAllText?.trim() || null,
  };
}

/**
 * A countdown may only run while the promotion window is active:
 * enabled && countdownEnabled && startsAt <= now < endsAt.
 * Before it starts or after it expires the countdown is hidden — it never
 * restarts and never shows 00:00:00.
 */
export function isAnnouncementCountdownActive(
  announcement: AnnouncementConfig,
  now: number = Date.now()
): boolean {
  if (!announcement.enabled || !announcement.countdownEnabled) return false;
  if (!announcement.startsAt || !announcement.endsAt) return false;
  const start = new Date(announcement.startsAt).getTime();
  const end = new Date(announcement.endsAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  return now >= start && now < end;
}

/** "2-year warranty" / "14-month warranty" — only called with a configured value. */
export function warrantyLabel(months: number): string {
  if (months >= 12 && months % 12 === 0) {
    const years = months / 12;
    return years === 1 ? "1-year warranty" : `${years}-year warranty`;
  }
  return `${months}-month warranty`;
}

/**
 * "7-day replacement for faulty items" — only called with a configured value.
 * The store does not accept change-of-mind returns, so never say "returns".
 */
export function replacementLabel(days: number): string {
  return `${days}-day replacement for faulty items`;
}
/** Free if every item ships free OR the order reaches the site-wide threshold. */
export function isShippingFree(subtotal: number, threshold: number, allFreeShipping: boolean): boolean {
  return allFreeShipping || subtotal >= threshold;
}
