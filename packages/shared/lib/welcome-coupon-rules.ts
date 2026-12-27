import {
  isPromoCurrentlyValid,
  type PromoCodeRecord,
} from "./db/promo-rules";

export const WELCOME_POPUP_STORAGE_KEY = "bnt_welcome_seen";
export const WELCOME_POPUP_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const WELCOME_POPUP_DELAY_MS = 20_000;

/** Codes the popup may show (newest first). Start time is re-checked in the browser. */
export function popupPromos(
  promos: PromoCodeRecord[],
  now = new Date()
): PromoCodeRecord[] {
  return promos.filter((p) => {
    if (!p.showPopup) return false;
    if (p.maxUsage != null && (p.usageCount ?? 0) >= p.maxUsage) return false;
    // Keep not-yet-started codes so a cached page can show them on time.
    const startsAt = p.startsAt && Date.parse(p.startsAt) > now.getTime() ? null : p.startsAt;
    return isPromoCurrentlyValid({ ...p, startsAt }, now).ok;
  });
}

export function welcomePopupStillHidden(
  seenAtIso: string | null,
  now = Date.now()
): boolean {
  if (!seenAtIso) return false;
  const seen = Date.parse(seenAtIso);
  if (Number.isNaN(seen)) return false;
  return now - seen < WELCOME_POPUP_TTL_MS;
}
