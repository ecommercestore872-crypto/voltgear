import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildCreatePlan,
  buildEditPlan,
  computeStockDeltas,
  isOrderLocked,
  promoWarning,
  type CatalogEntry,
  type EditItem,
  type EditRequest,
  type OrderEditState,
} from "./admin-order-edit-rules";

const catalog = (over: Partial<Record<string, Partial<CatalogEntry>>> = {}): Record<string, CatalogEntry> => ({
  a: { slug: "a", name: "Item A", price: 1200, quantity: 10, variants: [], ...over.a },
  b: {
    slug: "b",
    name: "Item B",
    price: 400,
    quantity: 5,
    variants: [
      { key: "red", name: "Red", sku: "B-RED", price: 500 },
      { key: "blue", name: "Blue", price: null },
    ],
    ...over.b,
  },
  u: { slug: "u", name: "Untracked", price: 300, quantity: null, variants: [], ...over.u },
});

const lineA: EditItem = { slug: "a", name: "Item A", price: 1000, quantity: 1, lineTotal: 1000 };

const state = (over: Partial<OrderEditState> = {}): OrderEditState => ({
  orderId: "ORD-1",
  version: 3,
  status: "new",
  customer: { name: "Ali Khan", phone: "+923001234567", address: "House 1, Street 2", city: "Lahore", email: "x@y.pk" },
  items: [lineA],
  shipping: 250,
  discount: 0,
  subtotal: 1000,
  total: 1250,
  promoCode: null,
  inventoryReserved: true,
  postexTrackingNumber: null,
  postexBookingState: "not_requested",
  ...over,
});

const request = (over: Partial<EditRequest> = {}): EditRequest => ({
  expectedVersion: 3,
  customer: { name: "Ali Khan", phone: "03001234567", address: "House 1, Street 2", city: "Lahore" },
  items: [{ slug: "a", quantity: 1 }],
  shipping: 250,
  discount: 0,
  ...over,
});

function ok(result: ReturnType<typeof buildEditPlan>) {
  assert.equal(result.ok, true, result.ok ? "" : result.error);
  if (!result.ok) throw new Error("unreachable");
  return result.plan;
}

describe("buildEditPlan prices and totals", () => {
  it("keeps the stored price on existing lines", () => {
    const plan = ok(buildEditPlan(state(), request({ items: [{ slug: "a", quantity: 2 }] }), catalog()));
    assert.equal(plan.items[0].price, 1000);
    assert.equal(plan.items[0].lineTotal, 2000);
  });

  it("uses the current price for new lines and the variant price when set", () => {
    const plan = ok(
      buildEditPlan(
        state(),
        request({ items: [{ slug: "a", quantity: 1 }, { slug: "b", variantKey: "red", quantity: 2 }, { slug: "b", variantKey: "blue", quantity: 1 }] }),
        catalog(),
      ),
    );
    const red = plan.items.find((i) => i.variantKey === "red");
    const blue = plan.items.find((i) => i.variantKey === "blue");
    assert.equal(red?.price, 500);
    assert.equal(red?.variantName, "Red");
    assert.equal(blue?.price, 400);
  });

  it("computes subtotal and total on the server", () => {
    const plan = ok(
      buildEditPlan(state(), request({ items: [{ slug: "a", quantity: 1 }, { slug: "u", quantity: 3 }], shipping: 200, discount: 100 }), catalog()),
    );
    assert.equal(plan.subtotal, 1900);
    assert.equal(plan.total, 2000);
  });

  it("refuses a discount above the items subtotal", () => {
    const r = buildEditPlan(state(), request({ discount: 1001 }), catalog());
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.status, 400);
      assert.match(r.error, /Discount/);
    }
  });

  it("refuses an edit that leaves the discount above the new subtotal", () => {
    const s = state({ items: [lineA, { slug: "u", name: "Untracked", price: 300, quantity: 1, lineTotal: 300 }], subtotal: 1300, discount: 1200, total: 350 });
    const r = buildEditPlan(s, request({ items: [{ slug: "a", quantity: 1 }], discount: 1200 }), catalog());
    assert.equal(r.ok, false);
  });

  it("refuses no items, bad quantities, negative shipping and unknown products", () => {
    for (const bad of [
      request({ items: [] }),
      request({ items: [{ slug: "a", quantity: 0 }] }),
      request({ items: [{ slug: "a", quantity: 1.5 }] }),
      request({ items: [{ slug: "a", quantity: -1 }] }),
      request({ shipping: -1 }),
      request({ items: [{ slug: "zzz", quantity: 1 }] }),
      request({ items: [{ slug: "b", variantKey: "green", quantity: 1 }] }),
    ]) {
      const r = buildEditPlan(state(), bad, catalog());
      assert.equal(r.ok, false);
      if (!r.ok) assert.equal(r.status, 400);
    }
  });

  it("merges duplicate lines into one", () => {
    const plan = ok(buildEditPlan(state(), request({ items: [{ slug: "a", quantity: 1 }, { slug: "a", quantity: 2 }] }), catalog()));
    assert.equal(plan.items.length, 1);
    assert.equal(plan.items[0].quantity, 3);
  });
});

describe("stock deltas", () => {
  it("takes stock when quantity goes up and returns it when it goes down or is removed", () => {
    const up = ok(buildEditPlan(state(), request({ items: [{ slug: "a", quantity: 4 }] }), catalog()));
    assert.deepEqual(up.stockDeltas, [{ slug: "a", delta: -3 }]);

    const s2 = state({ items: [{ ...lineA, quantity: 2, lineTotal: 2000 }], subtotal: 2000, total: 2250 });
    const removed = ok(buildEditPlan(s2, request({ items: [{ slug: "u", quantity: 1 }] }), catalog()));
    assert.deepEqual(removed.stockDeltas, [{ slug: "a", delta: 2 }]);

    const added = ok(buildEditPlan(state(), request({ items: [{ slug: "a", quantity: 1 }, { slug: "b", quantity: 1 }] }), catalog()));
    assert.deepEqual(added.stockDeltas, [{ slug: "b", delta: -1 }]);
  });

  it("counts a slug once even when it is on two lines (variants)", () => {
    const old: EditItem[] = [{ slug: "b", name: "Item B", price: 500, quantity: 2, variantKey: "red", lineTotal: 1000 }];
    const next: EditItem[] = [
      { slug: "b", name: "Item B", price: 500, quantity: 1, variantKey: "red", lineTotal: 500 },
      { slug: "b", name: "Item B", price: 400, quantity: 2, variantKey: "blue", lineTotal: 800 },
    ];
    assert.deepEqual(computeStockDeltas(old, next, catalog(), true), [{ slug: "b", delta: -1 }]);
  });

  it("ignores untracked products and unreserved orders", () => {
    assert.deepEqual(computeStockDeltas([], [{ slug: "u", name: "U", price: 300, quantity: 5, lineTotal: 1500 }], catalog(), true), []);
    assert.deepEqual(computeStockDeltas([lineA], [{ ...lineA, quantity: 5, lineTotal: 5000 }], catalog(), false), []);
  });

  it("refuses when stock is not enough", () => {
    const r = buildEditPlan(state(), request({ items: [{ slug: "a", quantity: 12 }] }), catalog());
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.status, 409);
      assert.match(r.error, /stock/i);
    }
  });
});

describe("locked orders", () => {
  it("detects every lock condition", () => {
    assert.equal(isOrderLocked({ status: "new", postexTrackingNumber: null, postexBookingState: "not_requested" }), false);
    assert.equal(isOrderLocked({ status: "new", postexTrackingNumber: null, postexBookingState: "rejected" }), false);
    assert.equal(isOrderLocked({ status: "processing", postexTrackingNumber: "T1", postexBookingState: "confirmed" }), true);
    assert.equal(isOrderLocked({ status: "new", postexTrackingNumber: null, postexBookingState: "unknown" }), true);
    assert.equal(isOrderLocked({ status: "shipped", postexTrackingNumber: null, postexBookingState: "not_requested" }), true);
    assert.equal(isOrderLocked({ status: "cancelled", postexTrackingNumber: null, postexBookingState: "not_requested" }), true);
  });

  it("allows only the note on a locked order", () => {
    const locked = state({ postexTrackingNumber: "T1", postexBookingState: "confirmed" });
    const addr = buildEditPlan(locked, request({ customer: { name: "Ali Khan", phone: "03001234567", address: "Another street 9", city: "Lahore" } }), catalog());
    assert.equal(addr.ok, false);
    if (!addr.ok) assert.equal(addr.status, 409);

    const note = ok(buildEditPlan(locked, request({ customer: { name: "Ali Khan", phone: "03001234567", address: "House 1, Street 2", city: "Lahore", note: "Call first" } }), catalog()));
    assert.equal(note.notesOnly, true);
    assert.equal(note.customer.note, "Call first");
    assert.deepEqual(note.audit.map((a) => a.field), ["customer.note"]);
  });

  it("treats a cancelled order as locked", () => {
    const r = buildEditPlan(state({ status: "cancelled" }), request({ shipping: 300 }), catalog());
    assert.equal(r.ok, false);
  });
});

describe("customer validation", () => {
  it("accepts common Pakistani phone formats and stores +92", () => {
    for (const phone of ["0300-1234567", "+92 300 1234567", "923001234567", "03001234567"]) {
      const plan = ok(buildEditPlan(state(), request({ customer: { name: "Ali Khan", phone, address: "House 1, Street 2", city: "Lahore" } }), catalog()));
      assert.equal(plan.customer.phone, "+923001234567");
    }
  });

  it("refuses bad phones, short names, short addresses and missing city", () => {
    const base = { name: "Ali Khan", phone: "03001234567", address: "House 1, Street 2", city: "Lahore" };
    for (const customer of [
      { ...base, phone: "0300123" },
      { ...base, phone: "abcdefghijk" },
      { ...base, phone: "" },
      { ...base, name: "A" },
      { ...base, address: "abc" },
      { ...base, city: "  " },
    ]) {
      const r = buildEditPlan(state(), request({ customer }), catalog());
      assert.equal(r.ok, false);
      if (!r.ok) assert.equal(r.status, 400);
    }
  });

  it("keeps fields the form does not send (email, province)", () => {
    const s = state({ customer: { name: "Ali Khan", phone: "+923001234567", address: "House 1, Street 2", city: "Lahore", email: "x@y.pk", province: "PB" } });
    const plan = ok(buildEditPlan(s, request(), catalog()));
    assert.equal(plan.customer.email, "x@y.pk");
    assert.equal(plan.customer.province, "PB");
  });
});

describe("audit entries", () => {
  it("lists only changed fields with old and new values", () => {
    const plan = ok(
      buildEditPlan(
        state(),
        request({ customer: { name: "Ali Khan", phone: "03001234567", address: "House 1, Street 2", city: "Karachi" }, items: [{ slug: "a", quantity: 3 }] }),
        catalog(),
      ),
    );
    const byField = Object.fromEntries(plan.audit.map((a) => [a.field, a]));
    assert.deepEqual(byField["customer.city"], { field: "customer.city", oldValue: "Lahore", newValue: "Karachi" });
    assert.deepEqual(byField["item.a.quantity"], { field: "item.a.quantity", oldValue: 1, newValue: 3 });
    assert.equal(byField["subtotal"].newValue, 3000);
    assert.equal(byField["customer.name"], undefined);
    assert.equal(byField["shipping"], undefined);
  });

  it("records added and removed lines", () => {
    const plan = ok(buildEditPlan(state(), request({ items: [{ slug: "b", variantKey: "red", quantity: 1 }] }), catalog()));
    const fields = plan.audit.map((a) => a.field);
    assert.ok(fields.includes("item.a.removed"));
    assert.ok(fields.includes("item.b:red.added"));
  });
});

describe("status", () => {
  it("allows forward moves only and never cancel", () => {
    assert.equal(ok(buildEditPlan(state(), request({ status: "processing" }), catalog())).status, "processing");
    const back = buildEditPlan(state({ status: "processing" }), request({ status: "new" }), catalog());
    assert.equal(back.ok, false);
    if (!back.ok) assert.equal(back.status, 409);
    const cancel = buildEditPlan(state(), request({ status: "cancelled" }), catalog());
    assert.equal(cancel.ok, false);
    if (!cancel.ok) assert.equal(cancel.status, 400);
  });

  it("returns null status when it is unchanged", () => {
    assert.equal(ok(buildEditPlan(state(), request({ status: "new" }), catalog())).status, null);
  });
});

describe("promo warning", () => {
  it("warns only when a promo code exists and items changed", () => {
    assert.match(promoWarning("SAVE10", true) ?? "", /promo/i);
    assert.equal(promoWarning("SAVE10", false), null);
    assert.equal(promoWarning(null, true), null);
  });

  it("adds the warning to the plan only when items changed", () => {
    const s = state({ promoCode: "SAVE10" });
    assert.equal(ok(buildEditPlan(s, request(), catalog())).warnings.length, 0);
    assert.equal(ok(buildEditPlan(s, request({ items: [{ slug: "a", quantity: 2 }] }), catalog())).warnings.length, 1);
  });
});

describe("buildCreatePlan", () => {
  it("prices every line at the current price and takes stock", () => {
    const r = buildCreatePlan(
      {
        source: "whatsapp",
        customer: { name: "Sara Ahmed", phone: "0311 1234567", address: "Flat 4, Block B", city: "Karachi" },
        items: [{ slug: "a", quantity: 2 }, { slug: "b", variantKey: "red", quantity: 1 }],
        shipping: 250,
        discount: 100,
      },
      catalog(),
    );
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.plan.subtotal, 2900);
    assert.equal(r.plan.total, 3050);
    assert.equal(r.plan.customer.phone, "+923111234567");
    assert.equal(r.plan.status, null);
    assert.deepEqual(r.plan.audit, []);
    assert.deepEqual(r.plan.stockDeltas, [{ slug: "a", delta: -2 }, { slug: "b", delta: -1 }]);
  });

  it("refuses an empty order, a bad source and not enough stock", () => {
    const base = { source: "phone" as const, customer: { name: "Sara Ahmed", phone: "03111234567", address: "Flat 4, Block B", city: "Karachi" }, shipping: 0, discount: 0 };
    assert.equal(buildCreatePlan({ ...base, items: [] }, catalog()).ok, false);
    assert.equal(buildCreatePlan({ ...base, source: "tv" as never, items: [{ slug: "a", quantity: 1 }] }, catalog()).ok, false);
    const r = buildCreatePlan({ ...base, items: [{ slug: "b", quantity: 9 }] }, catalog());
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 409);
  });
});
