import { StorefrontLink as Link } from "@/components/navigation/storefront-link";

/** Plain links to related pages, server-rendered so crawlers find the collections. */
export function CollectionLinks({
  heading,
  links,
}: {
  heading: string;
  links: { href: string; label: string }[];
}) {
  if (links.length === 0) return null;
  return (
    <nav
      aria-label={heading}
      className="mx-auto max-w-4xl px-4 pt-10 sm:px-6 lg:px-8"
    >
      <h2 className="text-lg font-bold text-slate-900">{heading}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="inline-block rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:border-slate-400"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
