import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { CatalogEntry, OrderEditState } from "./admin-order-edit-rules";
import {
  addProductToDraft,
  createDraftError,
  createDraftToBody,
  emptyDraft,
  draftFromState,
  draftItemsChanged,
  draftToRequest,
  draftTotals,
  setDraftLineVariant,
} from "./admin-order-editor-rules";

const catalog: Record<string, CatalogEntry> = {
  a: { slug: "a", name: "Item A", price: 1200, quantity: 10, variants: [] },
  b: {
    slug: "b",
    name: "Item B",
    price: 400,
    quantity: 5,
    variants: [
      { key: "red", name: "Red", price: 500 },
      { key: "blue", name: "Blue", price: null },
    ],
  },
};

const state: OrderEditState = {
  orderId: "ORD-1",
  version: 7,
  status: "new",
  customer: { name: "Ali Khan", phone: "+923001234567", address: "House 1, Street 2", city: "Lahore", note: "Gate 3" },
  items: [{ slug: "a", name: "Item A", price: 1000, quantity: 2, lineTotal: 2000 }],
  shipping: 250,
  discount: 100,
  subtotal: 2000,
  total: 2150,
  promoCode: "SAVE10",
  inventoryReserved: true,
  postexTrackingNumber: null,
  postexBookingState: "not_requested",
};

describe("order editor draft", () => {
  it("starts from the saved order", () => {
    const d = draftFromState(state, catalog);
    assert.equal(d.name, "Ali Khan");
    assert.equal(d.shipping, "250");
    assert.equal(d.discount, "100");
    assert.equal(d.status, "new");
    assert.equal(d.items[0].price, 1000);
  });

  it("sends no prices or totals to the server", () => {
    const req = draftToRequest(draftFromState(state, catalog), 7);
    assert.equal(req.expectedVersion, 7);
    assert.deepEqual(req.items, [{ slug: "a", quantity: 2 }]);
    assert.equal(JSON.stringify(req).includes("price"), false);
    assert.equal(JSON.stringify(req).includes("total"), false);
    assert.equal(req.shipping, 250);
    assert.equal(req.discount, 100);
  });

  it("omits status when it is unchanged and sends it when changed", () => {
    const d = draftFromState(state, catalog);
    assert.equal(draftToRequest(d, 7, "new").status, undefined);
    assert.equal(draftToRequest({ ...d, status: "processing" }, 7, "new").status, "processing");
  });

  it("treats blank money fields as zero", () => {
    const d = { ...draftFromState(state, catalog), shipping: "", discount: " " };
    const req = draftToRequest(d, 7);
    assert.equal(req.shipping, 0);
    assert.equal(req.discount, 0);
  });

  it("previews totals the same way the server does", () => {
    const d = draftFromState(state, catalog);
    assert.deepEqual(draftTotals(d), { subtotal: 2000, total: 2150, discountTooHigh: false });
    assert.equal(draftTotals({ ...d, discount: "2500" }).discountTooHigh, true);
  });

  it("adds a product at the current price and merges a repeat", () => {
    let d = draftFromState(state, catalog);
    d = addProductToDraft(d, catalog.b, "red");
    assert.equal(d.items.length, 2);
    assert.equal(d.items[1].price, 500);
    assert.equal(d.items[1].variantName, "Red");
    d = addProductToDraft(d, catalog.b, "red");
    assert.equal(d.items.length, 2);
    assert.equal(d.items[1].quantity, 2);
  });

  it("changing a variant reprices at the current price unless the saved line had it", () => {
    const original = { ...state, items: [{ slug: "b", name: "Item B", price: 450, quantity: 1, variantKey: "red", variantName: "Red", lineTotal: 450 }] };
    let d = draftFromState(original, catalog);
    d = setDraftLineVariant(d, 0, "blue", catalog.b, original.items);
    assert.equal(d.items[0].variantKey, "blue");
    assert.equal(d.items[0].price, 400);
    d = setDraftLineVariant(d, 0, "red", catalog.b, original.items);
    assert.equal(d.items[0].price, 450);
  });

  it("detects item changes for the promo warning", () => {
    const d = draftFromState(state, catalog);
    assert.equal(draftItemsChanged(d, state.items), false);
    assert.equal(draftItemsChanged({ ...d, items: [{ ...d.items[0], quantity: 3 }] }, state.items), true);
    assert.equal(draftItemsChanged({ ...d, name: "Someone Else" }, state.items), false);
  });
});

describe("manual order draft", () => {
  it("starts empty with a zero delivery charge and discount", () => {
    const d = emptyDraft();
    assert.equal(d.items.length, 0);
    assert.equal(d.shipping, "0");
    assert.equal(d.discount, "0");
  });

  it("builds a body with source and key and no prices", () => {
    let d = { ...emptyDraft(), name: "Sara Ahmed", phone: "0311 1234567", address: "Flat 4, Block B", city: "Karachi", shipping: "250" };
    d = addProductToDraft(d, catalog.a);
    const body = createDraftToBody(d, "instagram", "0f7a1c3e-1111-4222-8333-944455556666");
    assert.equal(body.source, "instagram");
    assert.equal(body.idempotencyKey, "0f7a1c3e-1111-4222-8333-944455556666");
    assert.deepEqual(body.items, [{ slug: "a", quantity: 1 }]);
    assert.equal(body.shipping, 250);
    assert.equal(JSON.stringify(body).includes("price"), false);
    assert.equal(JSON.stringify(body).includes("total"), false);
  });

  it("explains why an empty order cannot be saved", () => {
    assert.match(createDraftError(emptyDraft()) ?? "", /item/i);
    assert.equal(createDraftError(addProductToDraft(emptyDraft(), catalog.a)), null);
  });
});
