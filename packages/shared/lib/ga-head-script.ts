import { acceptedTikTokPurchase } from "./tiktok-checkout-result";
import { buildPurchasePayload } from "./tiktok-browser-events";

/** Google Analytics 4 measurement ID for buyntryy.com (public, not a secret). */
export const GA_MEASUREMENT_ID = "G-6W76TGJTTG";

/** Live site only: never on local dev or Vercel previews, so test visits do not pollute reports. */
export function gaEnabled(env: { NODE_ENV?: string; NEXT_PUBLIC_VERCEL_ENV?: string; NEXT_PUBLIC_GA_ENABLED?: string }): boolean {
  return (
    env.NODE_ENV === "production" &&
    env.NEXT_PUBLIC_VERCEL_ENV !== "preview" &&
    env.NEXT_PUBLIC_GA_ENABLED !== "false"
  );
}

/** Inline gtag setup. Skips visitors who send Global Privacy Control or Do Not Track. */
export function gaHeadScript(id: string = GA_MEASUREMENT_ID): string {
  return `if(!(navigator.globalPrivacyControl||navigator.doNotTrack==="1")){window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag("js",new Date());gtag("config","${id}");window.__GA_LOAD__=function(){var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=${id}";document.head.appendChild(s)};}`;
}

type GaPurchase = {
  transaction_id: string;
  value: number;
  currency: "PKR";
  items: Array<{ item_id: string; item_name: string; quantity: number; price?: number; item_category?: string }>;
};

/** GA4 purchase params from the accepted checkout response (same checks as the TikTok purchase). */
export function gaPurchaseParams(status: number, data: unknown): GaPurchase | null {
  const input = acceptedTikTokPurchase(status, data);
  const payload = input ? buildPurchasePayload(input) : null;
  if (!input || !payload) return null;
  return {
    transaction_id: input.orderId,
    value: payload.value,
    currency: "PKR",
    items: payload.contents.map((c) => ({
      item_id: c.content_id,
      item_name: c.content_name,
      quantity: c.quantity ?? 1,
      ...(c.price ? { price: c.price } : {}),
      ...(c.content_category ? { item_category: c.content_category } : {}),
    })),
  };
}

/** Sends the purchase only when the GA tag loaded (live site, no GPC/DNT). */
export function trackGaPurchase(status: number, data: unknown): boolean {
  const gtag = typeof window !== "undefined" ? (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag : undefined;
  const params = gtag ? gaPurchaseParams(status, data) : null;
  if (!gtag || !params) return false;
  gtag("event", "purchase", params);
  return true;
}
