"use client";

import { StorefrontLink as Link } from "@/components/navigation/storefront-link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { COOKIE_NOTICE_KEY } from "@/lib/cookie-notice";

/**
 * Notice, not a choice. Measurement (Meta, TikTok, Microsoft Clarity and order
 * attribution) runs for every visitor (see lib/tracking-policy.ts), so this bar
 * offers no accept/reject buttons that would not change anything. It only tells
 * visitors what happens and links to the policies. Dismissing it is remembered.
 *
 * It is rendered on the server (open by default) so it paints with the first screen and
 * is not a late, large text block that becomes the LCP element. Visitors who already
 * dismissed it are hidden before paint by cookieNoticeHeadScript (class bnt-notice-ok).
 */

export function CookieConsentBar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(true);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number>();
  const hidden = pathname?.startsWith("/admin") || pathname?.startsWith("/studio");

  useEffect(() => {
    try { setOpen(!window.localStorage.getItem(COOKIE_NOTICE_KEY)); } catch { setOpen(true); }
    return () => window.clearTimeout(closeTimer.current);
  }, []);

  function dismiss() {
    try { window.localStorage.setItem(COOKIE_NOTICE_KEY, "1"); } catch {}
    hide();
  }

  // Fade out and unmount without saving anything.
  function hide() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOpen(false);
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => setOpen(false), 150);
  }

  // Scrolling past ~80px only hides the notice for this visit (nothing is saved, so it
  // returns next visit). Only "Got it" or Escape saves. Not attached if already accepted.
  useEffect(() => {
    if (!open || hidden) return;
    try { if (window.localStorage.getItem(COOKIE_NOTICE_KEY)) return; } catch {}
    function onScroll() {
      if (window.scrollY <= 80) return;
      window.removeEventListener("scroll", onScroll);
      hide();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open, hidden]);

  if (!open || hidden) return null;

  return (
    <div
      id="cookie-notice"
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-notice-title"
      aria-describedby="cookie-notice-description"
      onKeyDown={(event) => { if (event.key === "Escape") dismiss(); }}
      className={`fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-3 right-[4.75rem] z-[100] flex items-center gap-2 rounded-xl border border-border bg-background p-2 text-foreground shadow-lg sm:bottom-5 sm:left-5 sm:right-auto sm:w-[360px] sm:flex-col sm:items-stretch sm:gap-0 sm:p-3 transition-opacity duration-150 motion-reduce:transition-none ${closing ? "pointer-events-none opacity-0" : ""}`}
    >
      <p id="cookie-notice-title" className="sr-only sm:not-sr-only sm:text-sm sm:font-bold">Made for a smoother checkout</p>
      <p id="cookie-notice-description" className="min-w-0 flex-1 text-[11px] leading-tight text-muted-foreground sm:mt-1 sm:text-xs sm:leading-snug">
        We use cookies to speed up checkout.{" "}
        <Link href="/cookies" className="underline">Cookie Policy</Link>
        {" · "}
        <Link href="/privacy-policy" className="underline">Privacy</Link>
      </p>
      <button
        type="button"
        onClick={dismiss}
        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:mt-2.5 sm:text-sm"
      >
        Got it
      </button>
    </div>
  );
}
