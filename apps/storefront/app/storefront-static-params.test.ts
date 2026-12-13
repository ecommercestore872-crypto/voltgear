import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import {
  isExplicitStorefrontRootSlug,
  storefrontCmsStaticParams,
} from "./[slug]/static-params";

const storefrontApp = dirname(fileURLToPath(import.meta.url));

function explicitRootPageSlugs(): string[] {
  return readdirSync(storefrontApp, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith("[") &&
        existsSync(join(storefrontApp, entry.name, "page.tsx")),
    )
    .map((entry) => entry.name)
    .sort();
}

describe("storefront root route ownership", () => {
  it("reserves every explicit top-level page from the CMS catch-all", () => {
    const unreserved = explicitRootPageSlugs().filter(
      (slug) => !isExplicitStorefrontRootSlug(slug),
    );

    assert.deepEqual(
      unreserved,
      [],
      `Add new explicit root pages to the CMS exclusion set: ${unreserved.join(", ")}`,
    );
  });

  it("keeps ordinary CMS pages eligible for catch-all prerendering", () => {
    assert.equal(isExplicitStorefrontRootSlug("brand-story"), false);
    assert.equal(isExplicitStorefrontRootSlug(" About "), true);
  });

  it("emits only non-blog CMS slugs that do not collide with explicit pages", () => {
    assert.deepEqual(
      storefrontCmsStaticParams([
        { slug: "about", pageType: "static" },
        { slug: "privacy-policy", pageType: "static" },
        { slug: "buying-guide", pageType: "blog" },
        { slug: "brand-story", pageType: "static" },
        { slug: "" },
      ]),
      [{ slug: "brand-story" }],
    );
  });
});

describe("unknown root address returns 404, not 500", () => {
  // Every Supabase read is "no-store". Next.js refuses that inside a prerendered route, so a
  // bare read in the CMS catch-all made any unknown address (for example /abc123) answer HTTP 500.
  const page = readFileSync(join(storefrontApp, "[slug]", "page.tsx"), "utf8");

  it("the catch-all page reads CMS pages only through the cached lookup", () => {
    assert.match(page, /fetchLivePageBySlugCached/);
    assert.doesNotMatch(page, /\bfetchPageBySlug\b/);
  });

  it("the catch-all page never lets a lookup error escape as a 500", () => {
    assert.match(page, /catch\s*\{\s*return null;/);
    assert.match(page, /notFound\(\)/);
  });

  it("addresses that were not built at deploy time are a real 404", () => {
    assert.match(page, /export const dynamicParams = false;/);
  });
});
