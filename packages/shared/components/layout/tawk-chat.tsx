"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

type TawkApi = {
  hideWidget?: () => void;
  showWidget?: () => void;
  onLoad?: () => void;
  customStyle?: unknown;
};

const PROPERTY_ID = process.env.NEXT_PUBLIC_TAWK_PROPERTY_ID;
const WIDGET_ID = process.env.NEXT_PUBLIC_TAWK_WIDGET_ID;

// Chat is hidden while the buyer pays or sees the order result.
function isHiddenPath(pathname: string) {
  return pathname.startsWith("/checkout") || pathname.startsWith("/order");
}

export function TawkChat() {
  const pathname = usePathname() || "/";
  const hidden = isHiddenPath(pathname);
  // Latches true the first time an allowed page is seen, so the script loads once only.
  const [load, setLoad] = useState(false);

  useEffect(() => {
    if (hidden) return;
    const w = window as Window & { Tawk_API?: TawkApi };
    // Keep the bubble above the mobile sticky "Add to cart" bar.
    w.Tawk_API = w.Tawk_API || {
      customStyle: {
        visibility: {
          desktop: { position: "br", xOffset: 20, yOffset: 20 },
          mobile: { position: "br", xOffset: 8, yOffset: 84 },
        },
      },
    };
    setLoad(true);
  }, [hidden]);

  useEffect(() => {
    const api = (window as Window & { Tawk_API?: TawkApi }).Tawk_API;
    if (!api) return;
    if (hidden) api.hideWidget?.();
    else api.showWidget?.();
  }, [hidden]);

  if (!PROPERTY_ID || !WIDGET_ID || !load) return null;

  return (
    <Script
      id="tawk-chat"
      strategy="lazyOnload"
      src={`https://embed.tawk.to/${PROPERTY_ID}/${WIDGET_ID}`}
      onLoad={() => {
        const api = (window as Window & { Tawk_API?: TawkApi }).Tawk_API;
        if (api && isHiddenPath(window.location.pathname)) api.hideWidget?.();
      }}
    />
  );
}
