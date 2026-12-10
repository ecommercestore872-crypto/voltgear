"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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

  useEffect(() => {
    try { setOpen(!window.localStorage.getItem(COOKIE_NOTICE_KEY)); } catch { setOpen(true); }
  }, []);

  if (!open || pathname?.startsWith("/admin") || pathname?.startsWith("/studio")) return null;

  function dismiss() {
    try { window.localStorage.setItem(COOKIE_NOTICE_KEY, "1"); } catch {}
    setOpen(false);
  }

  return (
    <div
      id="cookie-notice"
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-notice-title"
      aria-describedby="cookie-notice-description"
      onKeyDown={(event) => { if (event.key === "Escape") dismiss(); }}
      className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[100] mx-auto max-w-sm rounded-xl border border-border bg-background p-3 text-foreground shadow-lg sm:inset-x-auto sm:bottom-5 sm:left-5 sm:mx-0 sm:w-[360px]"
    >
      <p id="cookie-notice-title" className="text-sm font-bold">Made for a smoother checkout</p>
      <p id="cookie-notice-description" className="mt-1 text-xs leading-snug text-muted-foreground">
        We use cookies to remember your cart, speed up checkout and show you products and offers that suit you.{" "}
        <Link href="/cookies" className="underline">Cookie Policy</Link>
        {" · "}
        <Link href="/privacy-policy" className="underline">Privacy</Link>
      </p>
      <button
        type="button"
        onClick={dismiss}
        className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-3 text-sm font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Got it, continue shopping
      </button>
    </div>
  );
}
