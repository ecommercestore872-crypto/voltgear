"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Mount children only when the visitor scrolls close to them, so their code and
 * markup cost nothing on visits that never get there. `className` should reserve
 * about the final height.
 */
export function LoadNearViewport({
  children,
  className,
  margin = "800px",
}: {
  children: ReactNode;
  className?: string;
  margin?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: `${margin} 0px` },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [margin, near]);

  if (near) return <>{children}</>;
  return <div ref={ref} className={className} aria-hidden />;
}
