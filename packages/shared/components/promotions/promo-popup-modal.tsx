"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Copy, X } from "lucide-react";

import type { PromoType } from "@/lib/db/promo-rules";
import { formatPrice } from "@/lib/utils";
import {
  WELCOME_POPUP_DELAY_MS,
  WELCOME_POPUP_STORAGE_KEY,
  welcomePopupStillHidden,
} from "@/lib/welcome-coupon-rules";

export type PopupOffer = {
  code: string;
  type: PromoType;
  value: number;
  firstOrderOnly: boolean;
  oncePerCustomer?: boolean;
  startsAt: string | null;
  endsAt: string | null;
  title?: string | null;
  imageUrl?: string | null;
};

const DEFAULT_IMAGE = "/gadget/products/earbuds-buds-pro-3.webp";
const BURSTS = [
  { x: 52, y: 95, s: 1.1, delay: "0s" },
  { x: 352, y: 80, s: 0.8, delay: "0.6s" },
  { x: 350, y: 205, s: 1, delay: "1.2s" },
];
const RAYS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

function isLive(o: PopupOffer, now = Date.now()) {
  if (o.startsAt && now < Date.parse(o.startsAt)) return false;
  return !(o.endsAt && now > Date.parse(o.endsAt));
}

export function PromoPopupModal({ offers }: { offers: PopupOffer[] }) {
  const pathname = usePathname();
  const [offer, setOffer] = useState<PopupOffer | null>(null);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const open = offer !== null && !pathname?.startsWith("/checkout");
  const storageKey = (code: string) => `${WELCOME_POPUP_STORAGE_KEY}:${code}`;

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 639px)").matches;
    const delay = mobile ? Math.max(WELCOME_POPUP_DELAY_MS, 45_000) : WELCOME_POPUP_DELAY_MS;
    const timer = window.setTimeout(() => {
      // Dates are checked here, in the browser, because the page may be cached.
      const next = offers.find((o) => isLive(o));
      if (!next) return;
      if (welcomePopupStillHidden(window.localStorage.getItem(storageKey(next.code)))) return;
      setOffer(next);
    }, delay);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offers.map((o) => o.code).join()]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") handleClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function handleClose() {
    if (offer) window.localStorage.setItem(storageKey(offer.code), new Date().toISOString());
    setOffer(null);
  }

  async function handleCopy() {
    if (!offer) return;
    await navigator.clipboard.writeText(offer.code);
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
      handleClose();
    }, 1200);
  }

  if (!open) return null;

  const headline =
    offer.type === "percent"
      ? `${offer.value}% OFF`
      : offer.type === "fixed"
        ? `${formatPrice(offer.value)} OFF`
        : "FREE DELIVERY";
  const terms = [
    offer.firstOrderOnly ? "First order only" : null,
    offer.oncePerCustomer ? "1 use per customer" : null,
    offer.endsAt
      ? `Ends ${new Date(offer.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" })}`
      : null,
  ].filter(Boolean);

  return (
    <div
      className="gadget-theme fixed inset-0 z-[110] flex items-end justify-center bg-[#0a1610]/55 sm:items-center sm:p-4"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-coupon-title"
        className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[22px] bg-[#173124] text-center text-[#f7f1e3] sm:max-w-[400px] sm:rounded-[22px]"
      >
        <div className="relative h-[220px] overflow-hidden sm:h-[260px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={offer.imageUrl || DEFAULT_IMAGE}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0c1e15]/55 via-[#0c1e15]/25 to-[#173124]" />
          <svg
            viewBox="0 0 400 260"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 h-full w-full text-[#f0c976]"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden
          >
            {BURSTS.map((b) => (
              <g
                key={b.delay}
                transform={`translate(${b.x} ${b.y}) scale(${b.s})`}
              >
                <g className="animate-pulse motion-reduce:animate-none" style={{ animationDelay: b.delay }}>
                  {RAYS.map((a) => (
                    <path key={a} transform={`rotate(${a})`} d="M0 -10V-24M5 -30h.1" />
                  ))}
                </g>
              </g>
            ))}
            <path strokeWidth="5" d="M110 40h.1M300 35h.1M35 200h.1M84 228l6 8M316 141l9 5" />
          </svg>
          <span className="absolute left-3.5 top-3.5 rounded-full bg-[#173124] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#f0c976]">
            {offer.title || "Special offer"}
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={handleClose}
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#f7f1e3] text-[#173124]"
            aria-label="Close offer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pb-6 pt-3">
          <h2 id="welcome-coupon-title" className="text-5xl font-bold leading-none text-[#f0c976]">
            {headline}
          </h2>
          <p className="mt-2 text-sm">Apna code checkout par lagayen</p>
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border-[1.5px] border-dashed border-[#f0c976] py-2 pl-4 pr-2">
            <span className="min-w-0 break-all text-left font-mono text-xl font-bold tracking-[0.12em]">
              {offer.code}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#f0c976] px-4 py-3 text-sm font-semibold text-[#173124]"
            >
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          {terms.length > 0 ? <p className="mt-3 text-xs opacity-80">{terms.join(" · ")}</p> : null}
        </div>
      </div>
    </div>
  );
}
