import { test, expect } from "@playwright/test";
import { CART_KEY, dismissCookies, earbuds, fillCheckout, isolate, noHorizontalScroll, orderCount, seedCart, sql } from "./helpers";

test.beforeEach(async ({ context }) => {
  await isolate(context);
  sql("update products set quantity=1000 where slug in ('qa-earbuds','qa-power-bank','qa-free-ship','qa-urdu')");
});

test.describe("browse", () => {
  test("home, category, search and product page load without console errors or sideways scroll", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
    await page.goto("/"); await dismissCookies(page);
    await expect(page.locator("main")).toBeVisible(); await noHorizontalScroll(page);
    await page.goto("/products/earbuds");
    await expect(page.getByText("QA Earbuds").first()).toBeVisible(); await noHorizontalScroll(page);
    await page.goto("/search?q=earbuds");
    await expect(page.getByText("QA Earbuds").first()).toBeVisible();
    await page.goto("/product/qa-earbuds");
    await expect(page.getByRole("heading", { name: /QA Earbuds/ }).first()).toBeVisible();
    await expect(page.getByText(/2,000/).first()).toBeVisible(); await noHorizontalScroll(page);
    expect(errors, errors.join(" | ")).toEqual([]);
  });
  test("unknown page shows the 404 page", async ({ page }) => {
    const res = await page.goto("/this-page-does-not-exist-xyz");
    expect(res?.status()).toBe(404);
    await expect(page.getByText(/not found|404/i).first()).toBeVisible();
  });
});

test.describe("cart", () => {
  test("add, change quantity, survive refresh, remove", async ({ page }) => {
    await page.goto("/product/qa-earbuds"); await dismissCookies(page);
    await page.getByRole("button", { name: /order with cod/i }).first().click();
    await expect(page.getByRole("button", { name: /open cart, 1 item/i })).toBeVisible();
    await page.waitForTimeout(800); // drawer slide-in animation
    await page.getByRole("button", { name: "Increase quantity" }).last().click();
    await expect.poll(async () => JSON.parse((await page.evaluate((k) => localStorage.getItem(k), CART_KEY)) || "[]")[0]?.quantity).toBe(2);
    await page.reload();
    await expect.poll(async () => JSON.parse((await page.evaluate((k) => localStorage.getItem(k), CART_KEY)) || "[]")[0]?.quantity).toBe(2);
    await page.goto("/cart");
    await expect(page.getByText("QA Earbuds").first()).toBeVisible();
    await page.getByRole("button", { name: "Remove", exact: true }).first().click();
    await expect.poll(async () => (await page.evaluate((k) => localStorage.getItem(k), CART_KEY)) || "[]").toBe("[]");
  });
});

test.describe("checkout", () => {
  test.beforeEach(async ({ context }) => { await seedCart(context, [earbuds]); });
  const place = (page: import("@playwright/test").Page) => page.getByRole("button", { name: /place order/i }).first();

  test("valid order is saved once with the right money and the thank-you page opens", async ({ page }) => {
    const before = orderCount();
    await page.goto("/checkout"); await dismissCookies(page);
    const v = await fillCheckout(page);
    await place(page).click();
    await page.waitForURL(/\/order\/BNT-\d+/, { timeout: 30_000 });
    expect(orderCount()).toBe(before + 1);
    const id = page.url().match(/BNT-\d+/)![0];
    expect(sql(`select subtotal::int||'/'||shipping::int||'/'||total::int||'/'||status from orders where order_id='${id}'`)).toBe("2000/250/2250/new");
    expect(Number(sql(`select total from orders where order_id='${id}'`))).toBe(2250);
    expect(sql(`select customer->>'phone' from orders where order_id='${id}'`)).toContain(v.phone.slice(-10));
    await expect(page.getByText(id).first()).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("empty form shows errors and creates no order", async ({ page }) => {
    const before = orderCount();
    await page.goto("/checkout"); await dismissCookies(page);
    await place(page).click();
    // Inputs are "required": the browser blocks the submit and flags the first empty field.
    await expect.poll(() => page.locator("#name").evaluate((el) => (el as HTMLInputElement).validity.valueMissing)).toBe(true);
    expect(page.url()).toContain("/checkout");
    expect(orderCount()).toBe(before);
  });

  for (const bad of ["123", "0300123", "+1 555 123 4567", "0200 1234567"]) {
    test(`wrong phone "${bad}" is refused with a clear message`, async ({ page }) => {
      const before = orderCount();
      await page.goto("/checkout"); await dismissCookies(page);
      await fillCheckout(page, { phone: bad });
      await place(page).click();
      await expect(page.getByText(/pakistani mobile|mobile number/i).first()).toBeVisible();
      expect(orderCount()).toBe(before);
    });
  }

  test("Urdu name and address are saved correctly", async ({ page }) => {
    await page.goto("/checkout"); await dismissCookies(page);
    await fillCheckout(page, { name: "محمد علی خان", address: "مکان نمبر ۱۲، گلبرگ، لاہور" });
    await place(page).click();
    await page.waitForURL(/\/order\/BNT-\d+/, { timeout: 30_000 });
    const id = page.url().match(/BNT-\d+/)![0];
    expect(sql(`select customer->>'name' from orders where order_id='${id}'`)).toBe("محمد علی خان");
    await expect(page.getByText("محمد علی خان").first()).toBeVisible();
  });

  test("double click and rapid taps on Place order create exactly one order", async ({ page }) => {
    const before = orderCount();
    await page.goto("/checkout"); await dismissCookies(page);
    await fillCheckout(page);
    const btn = place(page);
    await btn.dblclick().catch(() => {});
    await btn.click({ timeout: 1000, force: true }).catch(() => {});
    await page.waitForURL(/\/order\/BNT-\d+/, { timeout: 30_000 });
    await page.waitForTimeout(1500);
    expect(orderCount()).toBe(before + 1);
  });

  test("back button after a successful order does not create or lose anything", async ({ page }) => {
    await page.goto("/checkout"); await dismissCookies(page);
    await fillCheckout(page); await place(page).click();
    await page.waitForURL(/\/order\/BNT-\d+/, { timeout: 30_000 });
    const after = orderCount();
    await page.goBack(); await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("body")).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/\/order\/BNT-\d+/);
    expect(orderCount()).toBe(after);
  });

  test("internet lost while placing the order: clear error, nothing saved, retry makes exactly one order", async ({ page, context }) => {
    const before = orderCount();
    await page.goto("/checkout"); await dismissCookies(page);
    await fillCheckout(page);
    await context.setOffline(true);
    await place(page).click();
    await expect(page.getByText(/couldn.?t|try again|connection|network|something went wrong/i).first()).toBeVisible({ timeout: 15_000 });
    expect(orderCount()).toBe(before);
    await context.setOffline(false);
    await place(page).click();
    await page.waitForURL(/\/order\/BNT-\d+/, { timeout: 30_000 });
    expect(orderCount()).toBe(before + 1);
  });

  test("slow server: button is locked while waiting, one order only", async ({ page }) => {
    const before = orderCount();
    await page.route("**/api/checkout", async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
    await page.goto("/checkout"); await dismissCookies(page);
    await fillCheckout(page);
    await place(page).click();
    await place(page).click({ force: true, timeout: 1000 }).catch(() => {});
    await page.waitForURL(/\/order\/BNT-\d+/, { timeout: 40_000 });
    expect(orderCount()).toBe(before + 1);
  });

  test("out of stock item: order refused with a message", async ({ page, context }) => {
    const before = orderCount();
    await context.clearCookies();
    await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify([{ slug: "qa-sold-out", name: "QA Sold Out", price: 2500, productId: "x", sku: "QA-SO-1", quantity: 1, freeShipping: false }])), CART_KEY);
    await page.goto("/checkout"); await dismissCookies(page);
    await fillCheckout(page); await place(page).click();
    await expect(page.getByText(/sold out|out of stock|no longer available/i).first()).toBeVisible({ timeout: 15_000 });
    expect(orderCount()).toBe(before);
  });

  test("price changed since the item was added: customer is told, no order at the old price", async ({ page }) => {
    const before = orderCount();
    await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify([{ slug: "qa-earbuds", name: "QA Earbuds", price: 1000, productId: "d95e3db1-41fd-4313-8b05-4f309f471e03", sku: "QA-EB-1", quantity: 1, freeShipping: false }])), CART_KEY);
    await page.goto("/checkout"); await dismissCookies(page);
    await fillCheckout(page); await place(page).click();
    await expect(page.getByText(/price.*(changed|updated)|prices? (has|have) changed/i).locator("visible=true").first()).toBeVisible({ timeout: 15_000 });
    expect(orderCount()).toBe(before);
    expect(sql("select count(*) from orders where subtotal=1000")).toBe("0");
  });

  test("tap targets: Place order is at least 44px tall on touch screens", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch only");
    await page.goto("/checkout"); await dismissCookies(page);
    const box = await place(page).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });
});
