import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { describeAuditField, formatAuditValue, groupAudit } from "./admin-order-history-rules";

describe("audit field names", () => {
  it("turns stored field names into plain words", () => {
    assert.equal(describeAuditField("customer.city"), "City");
    assert.equal(describeAuditField("customer.phone"), "Phone");
    assert.equal(describeAuditField("customer.note"), "Order note");
    assert.equal(describeAuditField("shipping"), "Delivery charge");
    assert.equal(describeAuditField("discount"), "Discount");
    assert.equal(describeAuditField("subtotal"), "Items subtotal");
    assert.equal(describeAuditField("total"), "Total");
    assert.equal(describeAuditField("status"), "Status");
    assert.equal(describeAuditField("order.created"), "Order created");
    assert.equal(describeAuditField("item.a.quantity"), "Quantity of a");
    assert.equal(describeAuditField("item.b:red.added"), "Added b (red)");
    assert.equal(describeAuditField("item.a.removed"), "Removed a");
  });

  it("keeps an unknown field readable", () => {
    assert.equal(describeAuditField("something.else"), "something.else");
  });
});

describe("audit values", () => {
  it("formats money, empty values and the creation record", () => {
    assert.match(formatAuditValue("shipping", 250), /250/);
    assert.equal(formatAuditValue("customer.city", ""), "empty");
    assert.equal(formatAuditValue("customer.city", null), "empty");
    assert.equal(formatAuditValue("item.a.quantity", 3), "3");
    assert.match(formatAuditValue("order.created", { source: "whatsapp", total: 2150 }), /whatsapp/);
  });
});

describe("grouping", () => {
  it("groups rows of one save together, newest first", () => {
    const rows = [
      { at: "2026-12-10T10:00:00Z", changeId: "c2", field: "shipping", oldValue: 250, newValue: 300, actor: "admin" },
      { at: "2026-12-10T10:00:00Z", changeId: "c2", field: "total", oldValue: 1250, newValue: 1300, actor: "admin" },
      { at: "2026-12-10T09:00:00Z", changeId: "c1", field: "order.created", oldValue: null, newValue: { source: "phone", total: 1250 }, actor: "ali@x.pk" },
    ];
    const groups = groupAudit(rows);
    assert.equal(groups.length, 2);
    assert.equal(groups[0].changeId, "c2");
    assert.equal(groups[0].entries.length, 2);
    assert.equal(groups[1].actor, "ali@x.pk");
  });
});
