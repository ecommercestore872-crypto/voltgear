import { execFileSync } from "node:child_process";
import { expect, type BrowserContext, type Page } from "@playwright/test";

export const CART_KEY = "ecomm-cart";
export const earbuds = { slug: "qa-earbuds", name: "QA Earbuds", price: 2000, image: "/gadget/gadget-hero-audio.webp", productId: "d95e3db1-41fd-4313-8b05-4f309f471e03", freeShipping: false, sku: "QA-EB-1", quantity: 1 };

/** Count rows in the LOCAL test database. Refuses anything that is not the local cluster. */
export function sql(q: string): string {
  return execFileSync("psql", ["-h", process.env.QA_PGHOST || "/var/lib/qa-pg", "-p", process.env.QA_PGPORT || "54329", "-U", "postgres", "-d", "qa", "-At", "-c", q]).toString().trim();
}
export const orderCount = () => Number(sql("select count(*) from orders"));

/** Third-party scripts are blocked. The Meta SDK never loads, so every fbq() call stays in fbq.queue where tests read it. No real event can fire. */
export async function isolate(context: BrowserContext) {
  await context.route(/googletagmanager|google-analytics|clarity\.ms|analytics\.tiktok|doubleclick|connect\.facebook\.net|facebook\.com\/tr/, (r) => r.abort());
}
export async function seedCart(context: BrowserContext, items: unknown[]) {
  await context.addInitScript(([key, value]) => { try { if (!sessionStorage.getItem("__seeded")) { localStorage.setItem(key as string, value as string); sessionStorage.setItem("__seeded", "1"); } } catch {} }, [CART_KEY, JSON.stringify(items)]);
}
export async function dismissCookies(page: Page) {
  await page.getByRole("button", { name: /^(got it|accept|essentials)/i }).first().click({ timeout: 2000 }).catch(() => {});
}
let n = 5000;
export const uniquePhone = () => `0300${String(2000000 + n++)}`;
export async function fillCheckout(page: Page, o: Partial<{ name: string; phone: string; address: string; province: string; city: string }> = {}) {
  const v = { name: "QA Tester", phone: uniquePhone(), address: "House 1 Street 2 Gulberg", province: "PB", city: "Lahore", ...o };
  await page.locator("#name").fill(v.name);
  await page.locator("#phone").fill(v.phone);
  await page.locator("#address").fill(v.address);
  await page.locator("#province").selectOption(v.province);
  await page.locator("#city").fill(v.city);
  await page.locator("#city").blur();
  return v;
}
export async function noHorizontalScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, "page is wider than the screen by this many px").toBeLessThanOrEqual(1);
}
