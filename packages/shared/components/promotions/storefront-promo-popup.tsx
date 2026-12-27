import { PromoPopupModal } from "@/components/promotions/promo-popup-modal";
import { listPromoCodesForStorefront } from "@/lib/db/promo-store";
import { popupPromos } from "@/lib/welcome-coupon-rules";

export async function StorefrontPromoPopup() {
  let offers: ReturnType<typeof popupPromos> = [];
  try {
    offers = popupPromos(await listPromoCodesForStorefront());
  } catch {
    offers = [];
  }

  return (
    <PromoPopupModal
      // Only what the popup prints; usage numbers stay on the server.
      offers={offers.map((p) => ({
        code: p.code,
        type: p.type,
        value: p.value,
        firstOrderOnly: p.firstOrderOnly,
        oncePerCustomer: p.oncePerCustomer,
        startsAt: p.startsAt,
        endsAt: p.endsAt,
        title: p.popupTitle,
        imageUrl: p.popupImageUrl,
      }))}
    />
  );
}
