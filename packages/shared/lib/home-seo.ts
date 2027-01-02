/** Home page title and description for Google, link previews and the browser tab. */
export const HOME_SEO = {
  title: "Buy n Try: Earbuds, Power Banks & Smartwatches in Pakistan",
  description:
    "Shop wireless earbuds, power banks, smartwatches and phone accessories at Buy n Try. Prices in PKR, cash on delivery across Pakistan.",
} as const;

// Old default text that was saved in site_settings.seo. It is not the owner's
// own wording, so it must not hide the current default.
const OLD_DEFAULTS = new Set([
  "Buy n Try — Earbuds, Airbuds, Smartwatches & Chargers in Pakistan",
  "Shop earbuds, airbuds, smartwatches, power banks and chargers at Buy n Try (buyntryy.com). Cash on delivery nationwide.",
  "Shop smartwatches, power banks, GaN chargers and wireless earbuds. Premium electronics accessories with fast shipping.",
]);

export function isOldHomeSeoText(value: string | null | undefined): boolean {
  return OLD_DEFAULTS.has((value ?? "").trim());
}

/** Text the owner writes in admin settings wins; old defaults do not. */
export function resolveHomeSeo(
  saved: { title?: string | null; description?: string | null } | null | undefined,
): { title: string; description: string } {
  const pick = (value: string | null | undefined, fallback: string) => {
    const text = (value ?? "").trim();
    return text && !isOldHomeSeoText(text) ? text : fallback;
  };
  return {
    title: pick(saved?.title, HOME_SEO.title),
    description: pick(saved?.description, HOME_SEO.description),
  };
}
