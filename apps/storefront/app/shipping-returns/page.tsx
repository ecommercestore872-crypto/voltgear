import type { Metadata } from "next";
import Link from "next/link";
import { Package, RefreshCw, Truck } from "lucide-react";

import {
  GadgetSupportCard,
  GadgetSupportLayout,
} from "@/components/gadget/gadget-support-layout";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import {
  DELIVERY_TIME_TEXT,
  normalizeSettings,
  replacementLabel,
} from "@/lib/site-config";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Shipping & Faulty Item Replacement",
  description:
    "Delivery times, delivery charges, cash on delivery, and replacement of faulty items.",
  alternates: { canonical: "/shipping-returns" },
};

export default async function ShippingReturnsPage() {
  const settings = await loadStorefrontSettings().catch(() => null);
  const config = normalizeSettings(settings);

  return (
    <GadgetSupportLayout
      eyebrow="Care"
      title="Shipping & replacements"
      description="When your order arrives, what delivery costs, and how we replace a faulty item."
      related={[
        { href: "/track", label: "Track your order" },
        { href: "/warranty", label: "Warranty policy" },
        { href: "/faq#payments", label: "Modes of payments" },
        { href: "/contact", label: "Contact us" },
      ]}
    >
      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <a
          href="#shipping"
          className="rounded-full bg-[var(--g-forest)] px-3 py-1.5 font-semibold text-[var(--g-white)]"
        >
          Shipping
        </a>
        <a
          href="#returns"
          className="rounded-full border border-[var(--g-line)] bg-[var(--g-white)] px-3 py-1.5 font-medium text-[var(--g-charcoal)] hover:border-[var(--g-forest)]"
        >
          Faulty item replacement
        </a>
      </div>

      <div className="space-y-4">
        <GadgetSupportCard
          id="shipping"
          icon={<Truck className="h-6 w-6" aria-hidden />}
          title="Shipping policy"
        >
          <p>
            We ship nationwide. Your order reaches your door in{" "}
            <strong className="text-[var(--g-charcoal)]">
              {DELIVERY_TIME_TEXT}
            </strong>{" "}
            from the day you place it.
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-4">
            <li>
              Delivery is free on any order that includes a product marked
              &ldquo;Free delivery&rdquo; on its product page.
            </li>
            {config.freeShippingThreshold > 0 ? (
              <li>
                Delivery is also free on any order of{" "}
                {formatPrice(config.freeShippingThreshold)} or more.
              </li>
            ) : null}
            <li>
              Otherwise a flat delivery charge of{" "}
              {formatPrice(config.shippingFee)} applies. Your cart and checkout
              always show the exact charge before you order.
            </li>
            <li>
              Track progress anytime on{" "}
              <Link
                href="/track"
                className="font-semibold text-[var(--g-forest)] hover:underline"
              >
                Track your order
              </Link>
              .
            </li>
          </ul>
        </GadgetSupportCard>

        <GadgetSupportCard
          id="returns"
          icon={<RefreshCw className="h-6 w-6" aria-hidden />}
          title="Faulty item replacement"
        >
          {config.returnWindowDays ? (
            <p>
              <strong className="text-[var(--g-charcoal)]">
                {replacementLabel(config.returnWindowDays)}
              </strong>
              . If your item is faulty, tell us within{" "}
              {config.returnWindowDays} days of delivery and we will replace
              it.
            </p>
          ) : (
            <p>
              If your item is faulty, contact us with your order number and we
              will arrange a replacement.
            </p>
          )}
          <ul className="mt-3 list-disc space-y-1.5 pl-4">
            <li>
              Replacement is for faulty items only. We do not accept returns or
              give refunds for a change of mind.
            </li>
            <li>
              Keep the original box and accessories so we can process the
              replacement.
            </li>
            <li>
              Faults after the replacement window are handled under our{" "}
              <Link
                href="/warranty"
                className="font-semibold text-[var(--g-forest)] hover:underline"
              >
                warranty
              </Link>
              .
            </li>
            <li>
              Start a request via{" "}
              <Link
                href="/contact"
                className="font-semibold text-[var(--g-forest)] hover:underline"
              >
                Contact us
              </Link>{" "}
              or WhatsApp — include order number and photos if relevant.
            </li>
          </ul>
        </GadgetSupportCard>

        <GadgetSupportCard
          icon={<Package className="h-6 w-6" aria-hidden />}
          title="What if my parcel is delayed?"
        >
          <p>
            Check{" "}
            <Link
              href="/track"
              className="font-semibold text-[var(--g-forest)] hover:underline"
            >
              order tracking
            </Link>{" "}
            first. If status hasn&apos;t moved for several working days,{" "}
            <Link
              href="/contact"
              className="font-semibold text-[var(--g-forest)] hover:underline"
            >
              register a complaint
            </Link>{" "}
            and we&apos;ll escalate with the courier.
          </p>
        </GadgetSupportCard>
      </div>
    </GadgetSupportLayout>
  );
}

export const revalidate = 3600;
