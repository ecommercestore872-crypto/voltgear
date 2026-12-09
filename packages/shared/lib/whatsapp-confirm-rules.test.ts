import assert from "node:assert/strict";
import test from "node:test";

import {
  WA_DEFAULT_KEY,
  buildWaMessage,
  waLink,
  waPhoneDigits,
  type WaOrderInput,
} from "./whatsapp-confirm-rules";

test("phone formats", () => {
  for (const p of ["03001234567", "0300-123 4567", "+92 300 1234567", "00923001234567", "923001234567", "3001234567"]) {
    assert.equal(waPhoneDigits(p), "923001234567", p);
  }
  for (const p of ["", "12345", "02112345678", "+1 415 555 2671", "0300123456"]) {
    assert.equal(waPhoneDigits(p), null, p);
  }
});

const base: WaOrderInput = {
  orderNumber: "BT-1001",
  name: "Ali",
  phone: "03001234567",
  address: "House 1",
  city: "Lahore",
  total: 12500,
  items: [{ slug: "watch", name: "Smart Watch", quantity: 1 }],
};

test("default template, single item", () => {
  const m = buildWaMessage(base, []);
  assert.ok(m.includes("Order #BT-1001"));
  assert.ok(m.includes("Product: Smart Watch"));
  assert.ok(m.includes("Total: Rs 12,500"));
  assert.ok(m.includes("Expected delivery: 2 to 4 working days"));
});

test("multi item lists each with quantity", () => {
  const m = buildWaMessage(
    { ...base, items: [{ slug: "a", name: "A", quantity: 2 }, { slug: "b", name: "B", variantName: "Black", quantity: 1 }] },
    [],
  );
  assert.ok(m.includes("- A x2\n- B (Black) x1"));
  assert.ok(m.includes("Quantity: 3"));
});

test("product template, delivery and note override default", () => {
  const m = buildWaMessage(base, [
    { product_slug: WA_DEFAULT_KEY, template: "DEFAULT {name}", delivery_time: "5 days", product_note: null },
    { product_slug: "watch", template: "Hi {name} {product_note} | {delivery_time}", delivery_time: "1 day", product_note: "Box included" },
  ]);
  assert.equal(m, "Hi Ali Box included | 1 day");
  const other = buildWaMessage({ ...base, items: [{ slug: "x", name: "X" }] }, [
    { product_slug: WA_DEFAULT_KEY, template: "DEFAULT {name} {delivery_time}", delivery_time: "5 days", product_note: null },
  ]);
  assert.equal(other, "DEFAULT Ali 5 days");
});

test("urdu and emoji survive encoding", () => {
  const msg = "سلام Ali 👍\nشکریہ";
  const link = waLink("0300 1234567", msg);
  assert.ok(link?.startsWith("https://wa.me/923001234567?text="));
  assert.equal(decodeURIComponent(link!.split("text=")[1]), msg);
  assert.equal(waLink("bad", msg), null);
});
