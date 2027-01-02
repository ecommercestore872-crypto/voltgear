"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Bring a checkout problem into view and move focus to it. */
export function revealCheckoutProblem(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  el.focus({ preventScroll: true });
}

/** Message box that shows itself: the Place order buttons sit far below it on phones. */
export function CheckoutProblemAlert({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => revealCheckoutProblem(ref.current), []);

  return (
    <div ref={ref} role="alert" tabIndex={-1} className={`${className} outline-none`}>
      {children}
    </div>
  );
}
