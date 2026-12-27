import { Banknote, RefreshCw, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";

import type { PublicSiteConfig } from "@/lib/site-config";
import { replacementLabel, warrantyLabel } from "@/lib/site-config";
import { formatPrice } from "@/lib/utils";

export function GadgetPdpTrustRow({
  config,
  freeShipping = false,
}: {
  config: PublicSiteConfig;
  /** This product ships free, so the store-wide threshold would only confuse. */
  freeShipping?: boolean;
}) {
  const threshold = Number(config.freeShippingThreshold ?? 0);
  const items = [
    config.codEnabled
      ? { icon: Banknote, label: "Cash on delivery" }
      : null,
    {
      icon: Truck,
      label: freeShipping
        ? "Free delivery on this product"
        : threshold > 0
          ? `Free shipping over ${formatPrice(threshold)}`
          : "Delivery shown at checkout",
    },
    config.warrantyMonths
      ? { icon: ShieldCheck, label: warrantyLabel(config.warrantyMonths) }
      : null,
    config.returnWindowDays
      ? { icon: RefreshCw, label: replacementLabel(config.returnWindowDays) }
      : null,
  ].filter(Boolean) as { icon: typeof Banknote; label: string }[];

  if (!items.length) return null;

  return (
    <div className="mt-4">
    <ul className="grid auto-cols-fr grid-flow-col gap-1 border-t border-[var(--g-line)] pt-3">
      {items.map(({ icon: Icon, label }) => (
        <li
          key={label}
          className="flex min-w-0 flex-col items-center gap-1.5 text-center text-[11px] font-semibold leading-tight text-[var(--g-charcoal)]"
        >
          <Icon
            className="h-5 w-5 shrink-0 text-[var(--g-forest)]"
            strokeWidth={1.75}
            aria-hidden
          />
          <span className="min-w-0">{label}</span>
        </li>
      ))}
    </ul>
    <Link href="/shipping-returns" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--g-forest)] underline-offset-2 hover:underline">
      Read delivery &amp; replacement policy
    </Link>
    </div>
  );
}
