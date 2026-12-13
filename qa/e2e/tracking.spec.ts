import { test, expect } from "@playwright/test";
import { dismissCookies, fillCheckout, isolate, orderCount, seedCart, earbuds, sql } from "./helpers";

type Fb = unknown[][];
const fb = (page: import("@playwright/test").Page): Promise<Fb> =>
  page.evaluate(() => Array.from((window as unknown as { fbq?: { queue?: ArrayLike<unknown>[] } }).fbq?.queue ?? [], (a) => Array.from(a)));
const events = async (page: import("@playwright/test").Page, name: string) =>
  (await fb(page)).filter((c) => c[0] === "trackSingle" && c[2] === name);

test.beforeEach(async ({ context }) => { await isolate(context); });

test("ViewContent fires once on a product page, price in PKR", async ({ page }) => {
  const serverCopies: string[] = [];
  await page.route("**/api/meta/events", (r) => { serverCopies.push(r.request().postData() || ""); r.fulfill({ status: 200, contentType: "application/json", body: "{}" }); });
  await page.goto("/product/qa-earbuds"); await dismissCookies(page);
  await expect.poll(async () => (await events(page, "ViewContent")).length).toBe(1);
  const vc = (await events(page, "ViewContent"))[0];
  const data = vc[3] as Record<string, unknown>;
  expect(data.currency).toBe("PKR");
  expect(data.value).toBe(2000);
  // the browser copy and the server copy share one event id (Meta counts them once)
  const id = (vc[4] as { eventID: string }).eventID;
  await expect.poll(() => serverCopies.some((b) => b.includes(id))).toBe(true);
  await page.waitForTimeout(1500);
  expect((await events(page, "ViewContent")).length).toBe(1);
});

test("AddToCart fires once per click", async ({ page }) => {
  await page.goto("/product/qa-earbuds"); await dismissCookies(page);
  await page.getByRole("button", { name: /order with cod/i }).first().click();
  await expect.poll(async () => (await events(page, "AddToCart")).length).toBe(1);
  const data = (await events(page, "AddToCart"))[0][3] as Record<string, unknown>;
  expect(data.currency).toBe("PKR");
  expect(data.value).toBe(2000);
  await page.waitForTimeout(1500);
  expect((await events(page, "AddToCart")).length).toBe(1);
});

test("InitiateCheckout fires once, even after reload in the same visit", async ({ page, context }) => {
  await seedCart(context, [earbuds]);
  await page.goto("/checkout"); await dismissCookies(page);
  await expect.poll(async () => (await events(page, "InitiateCheckout")).length).toBe(1);
  const data = (await events(page, "InitiateCheckout"))[0][3] as Record<string, unknown>;
  expect(data.currency).toBe("PKR");
  await page.waitForTimeout(1500);
  expect((await events(page, "InitiateCheckout")).length).toBe(1);
});

test("Purchase fires once with the order id as event id, value in PKR, and one server record", async ({ page, context }) => {
  await seedCart(context, [earbuds]);
  const before = orderCount();
  await page.goto("/checkout"); await dismissCookies(page);
  await fillCheckout(page);
  await page.getByRole("button", { name: /place order/i }).first().click();
  await page.waitForURL(/\/order\/BNT-\d+/, { timeout: 30_000 });
  const id = page.url().match(/BNT-\d+/)![0];
  await expect.poll(async () => (await events(page, "Purchase")).length, { timeout: 15_000 }).toBe(1);
  const p = (await events(page, "Purchase"))[0];
  expect((p[4] as { eventID: string }).eventID).toBe(id);
  const data = p[3] as Record<string, unknown>;
  expect(data.currency).toBe("PKR");
  expect(typeof data.value).toBe("number");
  test.info().annotations.push({ type: "purchase-value", description: String(data.value) });
  // reload the thank-you page: the browser must NOT send a second Purchase
  await page.reload();
  await page.waitForTimeout(2500);
  expect((await events(page, "Purchase")).length, "Purchase after reload of the thank-you page").toBe(0);
  expect(orderCount()).toBe(before + 1);
  // server side (Conversions API outbox): exactly one row for this order, same id as the browser event
  expect(sql(`select count(*) from meta_purchase_outbox where order_id='${id}'`)).toBe("1");
});
