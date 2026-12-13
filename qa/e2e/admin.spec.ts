import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import fs from "node:fs";
import { sql } from "./helpers";

const ADMIN = process.env.QA_ADMIN_URL || "http://127.0.0.1:3001";
const env = Object.fromEntries(
  fs.readFileSync(process.env.QA_ENV_FILE || "/var/lib/qa-pg/app.env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

// The login endpoint is rate limited (8 tries per 15 min per IP), so sign in once and keep the cookie
// in a file (workers restart after a failed test, so a variable would be lost).
const COOKIE_FILE = ".qa-private/admin-cookies.json";
async function signIn(context: BrowserContext) {
  let pairs: string[] = [];
  try {
    if (Date.now() - fs.statSync(COOKIE_FILE).mtimeMs < 10 * 60_000) pairs = JSON.parse(fs.readFileSync(COOKIE_FILE, "utf8"));
  } catch { /* no cached cookie yet */ }
  if (!pairs.length) {
    const r = await context.request.post(`${ADMIN}/api/admin/login`, { data: { password: env.ADMIN_TOKEN } });
    expect(r.status(), "admin login (429 = wait 15 min or restart the local admin)").toBe(200);
    pairs = r.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value.split(";")[0]);
    expect(pairs.length, "login must set a session cookie").toBeGreaterThan(0);
    fs.mkdirSync(".qa-private", { recursive: true });
    fs.writeFileSync(COOKIE_FILE, JSON.stringify(pairs), { mode: 0o600 });
  }
  await context.addCookies(pairs.map((p) => ({ name: p.slice(0, p.indexOf("=")), value: p.slice(p.indexOf("=") + 1), url: ADMIN })));
}
async function recordWindowOpen(page: Page) {
  await page.addInitScript(() => { (window as unknown as { __opened: string[] }).__opened = []; window.open = ((u?: string | URL) => { (window as unknown as { __opened: string[] }).__opened.push(String(u)); return null; }) as typeof window.open; });
}
const newOrderId = () => sql("select order_id from orders order by created_at desc limit 1");

test.describe("admin: not signed in", () => {
  test("admin pages send you to the login page", async ({ page }) => {
    for (const path of ["/admin", "/admin/orders", "/admin/products", "/admin/settings"]) {
      await page.goto(`${ADMIN}${path}`);
      await expect(page).toHaveURL(/\/admin\/login/);
    }
  });
  test("admin API refuses without login", async ({ request }) => {
    for (const path of ["/api/admin/products", "/api/admin/orders", "/api/orders"]) {
      const r = await request.get(`${ADMIN}${path}`, { maxRedirects: 0 });
      expect([401, 403, 307, 308, 404, 405], `${path} -> ${r.status()}`).toContain(r.status());
      expect(r.status(), `${path} must not be 200`).not.toBe(200);
    }
  });
  test("wrong password is refused and no session cookie is set", async ({ page, context }, info) => {
    test.skip(info.project.name !== "desktop-chrome", "one try is enough; every try counts against the login rate limit");
    await page.goto(`${ADMIN}/admin/login`);
    await page.locator("input[type=password]").fill("definitely-wrong-password");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    const cookies = await context.cookies(ADMIN);
    expect(cookies.filter((c) => /admin/i.test(c.name))).toEqual([]);
  });
});

test.describe("admin: signed in", () => {
  test.beforeEach(async ({ context }) => { await signIn(context); });

  test("dashboard and the main lists open without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const path of ["/admin", "/admin/orders", "/admin/products", "/admin/whatsapp", "/admin/settings", "/admin/discounts"]) {
      const res = await page.goto(`${ADMIN}${path}`);
      expect(res?.status(), path).toBeLessThan(400);
      await expect(page.locator("main, body")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test("open an order, move it from new to processing, history is written", async ({ page }) => {
    const id = sql("select order_id from orders where status='new' order by created_at desc limit 1");
    expect(id, "needs a seeded new order").toMatch(/^BNT-\d+/);
    await page.goto(`${ADMIN}/admin/orders/${id}`);
    await expect(page.getByText(id).first()).toBeVisible();
    const statusSelect = page.getByLabel("Status").last(); // the "Update status" card
    // the page is still hydrating at first and can reset the field, so retry until the choice sticks
    await expect(async () => {
      await statusSelect.selectOption("processing");
      await page.waitForTimeout(300);
      await expect(statusSelect).toHaveValue("processing", { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await page.getByRole("button", { name: /^update$/i }).click();
    await expect.poll(() => sql(`select status from orders where order_id='${id}'`), { timeout: 15_000 }).toBe("processing");
    expect(Number(sql(`select count(*) from order_status_history h join orders o on o.id=h.order_id where o.order_id='${id}' and h.status='processing'`))).toBeGreaterThanOrEqual(1);
  });

  test("WhatsApp confirm: button opens wa.me with an international number and a filled-in message", async ({ page }) => {
    await recordWindowOpen(page);
    await page.goto(`${ADMIN}/admin/whatsapp?filter=new&days=all&all=1`);
    const btn = page.getByRole("button", { name: /^whatsapp$/i }).first();
    await expect(btn).toBeVisible({ timeout: 15_000 });
    await btn.click();
    const opened = await expect.poll(() => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened.length)).toBeGreaterThan(0).then(() => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened[0]));
    const u = new URL(opened);
    expect(u.hostname).toBe("wa.me");
    expect(u.pathname.slice(1), "number must be digits only, country code 92, no leading 0 or +").toMatch(/^923\d{9}$/);
    const text = u.searchParams.get("text") || "";
    expect(text.length).toBeGreaterThan(20);
    expect(text, "no unfilled {placeholders}").not.toMatch(/\{[a-z_]+\}|undefined|null/i);
    expect(text).toMatch(/BNT-\d+|Rs/i);
  });

  test("create a manual order from the admin (WhatsApp source), stock goes down once", async ({ page }) => {
    sql("update products set quantity=1000 where slug='qa-earbuds'");
    const before = Number(sql("select count(*) from orders"));
    await page.goto(`${ADMIN}/admin/orders/new`);
    await page.getByLabel("Name").fill("Manual QA");
    await page.getByLabel("Phone").fill("03005550142");
    await page.getByLabel("Address").fill("Street 9 DHA");
    await page.getByLabel("City").fill("Karachi");
    await page.getByPlaceholder(/search product/i).fill("QA Earbuds");
    await page.getByRole("button", { name: /^\+?\s*add$/i }).first().click();
    const create = page.getByRole("button", { name: /create order/i });
    await expect(create).toBeEnabled();
    // On phones the "new order alerts" popup and bell float over this button (finding), so close the popup and tap the left side.
    await page.getByText(/get an alert for new orders/i).locator("xpath=..").getByRole("button").last().click({ timeout: 2000 }).catch(() => {});
    await create.click({ position: { x: 20, y: 15 } });
    await expect.poll(() => Number(sql("select count(*) from orders")), { timeout: 15_000 }).toBe(before + 1);
    const id = newOrderId();
    expect(sql(`select subtotal::int from orders where order_id='${id}'`)).toBe("2000");
    expect(sql("select quantity from products where slug='qa-earbuds'")).toBe("999");
  });
});
