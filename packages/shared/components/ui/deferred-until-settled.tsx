"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

const EVENTS = ["pointerdown", "keydown", "touchstart", "scroll"] as const;

/**
 * Mount children once the page has loaded and gone idle, or on the visitor's
 * first touch/scroll/key press, or when they leave. With delayMs, waits that
 * long after load instead of waiting for idle. Keeps third-party pixels
 * off the critical path without losing early actions.
 */
export function DeferredUntilSettled({ children, delayMs }: { children: ReactNode; delayMs?: number }) {
  const [ready, setReady] = useState(false);
  const delay = useRef(delayMs); // read once, at first mount

  useEffect(() => {
    let idleId: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => setReady(true);
    const idle = () => {
      if (delay.current) {
        timer = setTimeout(run, delay.current);
      } else if ("requestIdleCallback" in window) {
        idleId = window.requestIdleCallback(run, { timeout: 1500 });
      } else {
        timer = setTimeout(run, 1000);
      }
    };
    for (const type of EVENTS) window.addEventListener(type, run, { capture: true, passive: true });
    window.addEventListener("pagehide", run);
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
    return () => {
      for (const type of EVENTS) window.removeEventListener(type, run, { capture: true });
      window.removeEventListener("pagehide", run);
      window.removeEventListener("load", idle);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, []);

  return ready ? <>{children}</> : null;
}
