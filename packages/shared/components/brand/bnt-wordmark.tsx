import { SHOPPER_BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** "buy n try" logo: the red n is a shopping bag. Width follows the height. */
export function BntWordmark({
  invert = false,
  compact = false,
  priority = false,
  className,
}: {
  invert?: boolean;
  compact?: boolean;
  priority?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local SVG, sharp at any size */}
      <img
        src={invert ? SHOPPER_BRAND.logoOnDarkSrc : SHOPPER_BRAND.logoSrc}
        alt={SHOPPER_BRAND.spokenName}
        width={387}
        height={102}
        decoding={priority ? "sync" : "async"}
        fetchPriority={priority ? "high" : "auto"}
        className={cn("w-auto shrink-0", compact ? "h-9" : "h-10")}
      />
    </span>
  );
}
