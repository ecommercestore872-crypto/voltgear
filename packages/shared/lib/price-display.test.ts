import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "node:test";

it("the price never animates its size, so it cannot overlap the crossed-out price", () => {
  const css = readFileSync(resolve(process.cwd(), "apps/storefront/app/globals.css"), "utf8");
  const rule = css.match(/\.gadget-theme \.g-price-pop\s*\{[^}]*\}/)?.[0] ?? "";
  assert.doesNotMatch(rule, /animation\s*:/);
  assert.doesNotMatch(css, /@keyframes g-price-pop/);
});
