import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import { dismissCookies, earbuds, isolate, seedCart } from "./helpers";

test.beforeEach(async ({ context }) => { await isolate(context); });

const pages = ["/", "/products/earbuds", "/product/qa-earbuds", "/cart", "/checkout", "/contact", "/shipping-returns", "/warranty", "/privacy-policy", "/terms-of-service", "/track"];

test.describe("accessibility (axe): no serious or critical problems", () => {
  for (const path of pages) {
    test(`axe ${path}`, async ({ page, context }, info) => {
      await seedCart(context, [earbuds]);
      await page.goto(path); await dismissCookies(page);
      await page.waitForLoadState("networkidle").catch(() => {});
      const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      fs.mkdirSync(".qa-private/axe", { recursive: true });
      fs.writeFileSync(`.qa-private/axe/${info.project.name}${path.replace(/\W+/g, "_")}.json`, JSON.stringify(res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help, sample: v.nodes.slice(0, 2).map((n) => n.target), why: v.nodes[0]?.any?.[0]?.message })), null, 1));
      expect(bad.map((v) => `${v.id} (${v.impact}, ${v.nodes.length} nodes)`), path).toEqual([]);
    });
  }
});

test.describe("SEO basics on the product page", () => {
  test("title, description, canonical, Open Graph, Product schema", async ({ page }) => {
    await page.goto("/product/qa-earbuds");
    expect((await page.title()).length).toBeGreaterThan(10);
    const meta = async (sel: string) => page.locator(sel).first().getAttribute("content");
    expect((await meta('meta[name="description"]'))?.length ?? 0).toBeGreaterThan(30);
    expect(await page.locator('link[rel="canonical"]').first().getAttribute("href")).toMatch(/\/product\/qa-earbuds$/);
    expect(await meta('meta[property="og:title"]')).toBeTruthy();
    expect(await meta('meta[property="og:image"]')).toBeTruthy();
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const nodes = ld.flatMap((t) => { try { const j = JSON.parse(t); return Array.isArray(j) ? j : j["@graph"] ?? [j]; } catch { return []; } });
    const product = nodes.find((n: { "@type"?: string | string[] }) => [n["@type"]].flat().includes("Product")) as { offers?: { price?: string | number; priceCurrency?: string; availability?: string } | Array<{ price?: string | number; priceCurrency?: string }> } | undefined;
    expect(product, "Product JSON-LD present").toBeTruthy();
    const offer = Array.isArray(product!.offers) ? product!.offers[0] : product!.offers;
    expect(String(offer?.price)).toBe("2000");
    expect(offer?.priceCurrency).toBe("PKR");
  });
  test("robots.txt and sitemap.xml exist and do not expose admin or checkout", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const txt = await robots.text();
    expect(txt).toMatch(/sitemap:/i);
    const sm = await request.get("/sitemap.xml");
    expect(sm.status()).toBe(200);
    const xml = await sm.text();
    expect(xml).toContain("<urlset");
    expect(xml).not.toMatch(/\/admin|\/checkout|\/api\//);
  });
});
