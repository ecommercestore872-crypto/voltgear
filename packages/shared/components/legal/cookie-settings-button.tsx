import { StorefrontLink as Link } from "@/components/navigation/storefront-link";

/** Footer link to the cookie notice. There are no switches: measurement is always on. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <Link href="/cookies" className={className}>
      Cookie notice
    </Link>
  );
}
