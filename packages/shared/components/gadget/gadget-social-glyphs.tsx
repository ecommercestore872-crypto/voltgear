import { useId } from "react";

import type { SocialPlatformId } from "@/lib/social-links-rules";

const TIKTOK_NOTE =
  "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z";

export function GadgetSocialGlyph({
  platform,
  className = "h-9 w-9",
}: {
  platform: SocialPlatformId;
  className?: string;
}) {
  // The phone and laptop footers both render this icon. A shared gradient id
  // would point at the hidden copy, and the icon would lose its colour.
  const gradientId = `ig-${useId().replace(/:/g, "")}`;

  if (platform === "instagram") {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden fill="none">
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="8" y1="40" x2="40" y2="8">
            <stop stopColor="#F58529" />
            <stop offset="0.45" stopColor="#DD2A7B" />
            <stop offset="1" stopColor="#8134AF" />
          </linearGradient>
        </defs>
        <rect x="6" y="6" width="36" height="36" rx="11" stroke={`url(#${gradientId})`} strokeWidth="3" />
        <circle cx="24" cy="24" r="9" stroke={`url(#${gradientId})`} strokeWidth="3" />
        <circle cx="35" cy="13" r="2.5" fill="#DD2A7B" />
      </svg>
    );
  }
  if (platform === "tiktok") {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden fill="none">
        <g transform="translate(7 6) scale(1.45)">
          <path d={TIKTOK_NOTE} fill="#25F4EE" transform="translate(-0.7 -0.5)" />
          <path d={TIKTOK_NOTE} fill="#FE2C55" transform="translate(0.7 0.5)" />
          <path d={TIKTOK_NOTE} fill="#0f172a" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden fill="none">
      <rect x="6" y="6" width="36" height="36" rx="10" fill="#1877F2" />
      <path d="M27.2 24.8h3.2l1.4-4.6h-3.2v-2.9c0-1.3.4-2.2 2.2-2.2h1.7V10.8c-.3 0-1.5-.1-2.9-.1-2.9 0-4.9 1.8-4.9 5v3.5h-3.3v4.6h3.3V38h4.7V24.8Z" fill="white" />
    </svg>
  );
}