import {
  Banknote,
  ChevronDown,
  RefreshCw,
  ShieldCheck,
  Truck,
} from "lucide-react";

import {
  DELIVERY_TIME_TEXT,
  warrantyLabel,
  type PublicSiteConfig,
} from "@/lib/site-config";
import { formatPrice } from "@/lib/utils";

function pillars(config: PublicSiteConfig) {
  return [
    {
      icon: Banknote,
      title: "Cash on Delivery",
      detail: "Pay the rider when your order arrives",
    },
    {
      icon: Truck,
      title: `Delivery in ${DELIVERY_TIME_TEXT}`,
      detail: `Free on marked products, otherwise ${formatPrice(config.shippingFee)}`,
    },
    {
      icon: ShieldCheck,
      title: warrantyLabel(config.warrantyMonths),
      detail: "Official Buy n Try warranty",
    },
    {
      icon: RefreshCw,
      title: "7-day replacement",
      detail: "For wrong, damaged or faulty items",
    },
  ];
}

function faqs(config: PublicSiteConfig) {
  const threshold =
    config.freeShippingThreshold > 0
      ? ` or when your order reaches ${formatPrice(config.freeShippingThreshold)}`
      : "";
  return [
    {
      q: "Is Cash on Delivery available?",
      a: "Yes. You can choose cash on delivery and pay the rider in cash at the time of delivery. You can also pay online with your debit or credit card.",
    },
    {
      q: "Are there any delivery charges?",
      a: `Delivery is free when your order includes a product marked free delivery${threshold}. Otherwise a flat ${formatPrice(config.shippingFee)} delivery charge applies. Your cart and checkout show the exact amount before you order, and you pay the rider only that total.`,
    },
    {
      q: "How long does delivery take?",
      a: `${DELIVERY_TIME_TEXT.charAt(0).toUpperCase()}${DELIVERY_TIME_TEXT.slice(1)} from order to door.`,
    },
    {
      q: "What if my product is damaged or faulty?",
      a: "We will process a replacement. Report a wrong or physically damaged item within 24 hours of receiving it, and a functionality issue (Bluetooth, display, calling) within 7 days. Keep the original box and accessories. We do not accept returns for a change of mind.",
    },
    {
      q: "Can I change or cancel my order?",
      a: "Yes, before it is dispatched. Our team calls to confirm your order, and orders usually ship within 4 hours, so ask for changes on that call.",
    },
  ];
}

export function GadgetConfidenceFaq({ config }: { config: PublicSiteConfig }) {
  return (
    <section
      className="px-3 py-8 sm:px-5 sm:py-12 lg:px-8"
      aria-labelledby="confidence-heading"
    >
      <div className="mx-auto max-w-6xl space-y-10 sm:space-y-14">
        <div>
          <div className="login-section-head mb-5 sm:mb-7">
            <div>
              <p className="gadget-eyebrow mb-1.5">Buy n Try promise</p>
              <h2
                id="confidence-heading"
                className="login-section-title text-2xl sm:text-3xl"
              >
                Order with confidence
              </h2>
            </div>
          </div>
          <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {pillars(config).map(({ icon: Icon, title, detail }) => (
              <li
                key={title}
                className="flex flex-col items-start gap-3 rounded-[1.5rem] bg-white p-4 sm:p-6"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--g-forest)] text-white">
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                </span>
                <div>
                  <p className="m-0 text-[15px] font-extrabold text-[var(--g-charcoal)] sm:text-base">
                    {title}
                  </p>
                  <p className="m-0 mt-1 text-[12px] leading-snug text-[var(--g-taupe)] sm:text-sm">
                    {detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="login-section-head mb-5 sm:mb-7">
            <div>
              <p className="gadget-eyebrow mb-1.5">FAQ</p>
              <h2 className="login-section-title text-2xl sm:text-3xl">
                Common questions
              </h2>
            </div>
          </div>
          <div className="space-y-2.5">
            {faqs(config).map(({ q, a }) => (
              <details
                key={q}
                className="group rounded-[1.25rem] bg-white px-5 py-4 sm:px-6"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-bold text-[var(--g-charcoal)] sm:text-base [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown
                    className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-[var(--g-charcoal)]/75">
                  {a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
