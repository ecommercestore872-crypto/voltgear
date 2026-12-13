import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

/**
 * Production returned 500 (not 404) for unknown one-word URLs because the
 * /[slug] page read Supabase with a bare no-store fetch while the route is
 * ISR ("Page changed from static to dynamic at runtime"). The page must use
 * the cached loader so a missing page falls through to notFound().
 */
const src = readFileSync(new URL("./[slug]/page.tsx", import.meta.url), "utf8");

describe("/[slug] page reads are cached", () => {
  it("uses fetchLivePageBySlugCached, never the bare fetchPageBySlug", () => {
    assert.match(src, /fetchLivePageBySlugCached/);
    assert.doesNotMatch(src, /\bfetchPageBySlug\b/);
  });
});
