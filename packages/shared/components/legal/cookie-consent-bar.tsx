"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Notice, not a choice. Measurement (Meta, TikTok, Microsoft Clarity and order
 * attribution) runs for every visitor (see lib/tracking-policy.ts), so this bar
 * offers no accept/reject buttons that would not change anything. It only tells
 * visitors what happens and links to the policies. It is a one-line 40px strip
 * at the very bottom; while it shows, it sets --cookie-strip-h so the sticky
 * order bars and the WhatsApp button sit above it instead of under it.
 * It dismisses itself after a few seconds and the dismissal is remembered.
 */
const NOTICE_KEY = "bnt-tracking-notice-v1";
const STRIP_HEIGHT = "calc(40px + env(safe-area-inset-bottom))";
const AUTO_DISMISS_MS = 6000;

export function CookieConsentBar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const hidden = pathname?.startsWith("/admin") || pathname?.startsWith("/studio");

  useEffect(() => {
    try { setOpen(!window.localStorage.getItem(NOTICE_KEY)); } catch { setOpen(true); }
  }, []);

  const visible = open && !hidden;

  function dismiss() {
    try { window.localStorage.setItem(NOTICE_KEY, "1"); } catch {}
    setOpen(false);
  }

  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.style.setProperty("--cookie-strip-h", STRIP_HEIGHT);
    const timer = window.setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => {
      window.clearTimeout(timer);
      root.style.removeProperty("--cookie-strip-h");
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie notice"
      onKeyDown={(event) => { if (event.key === "Escape") dismiss(); }}
      className="fixed inset-x-0 bottom-0 z-[100] flex h-10 items-center justify-between gap-3 border-t border-border bg-background px-3 pb-[env(safe-area-inset-bottom)] text-[11px] leading-none text-foreground box-content"
    >
      <p className="min-w-0 truncate text-muted-foreground">
        We use cookies to speed up checkout.{" "}
        <Link href="/cookies" className="font-semibold underline">Cookie Policy</Link>
      </p>
      <button
        type="button"
        onClick={dismiss}
        className="inline-flex h-8 shrink-0 items-center rounded-md px-3 text-xs font-bold text-primary"
      >
        OK
      </button>
    </div>
  );
}
