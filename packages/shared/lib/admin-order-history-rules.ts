import { formatPrice } from "@/lib/utils";

export type AuditRow = {
  at: string;
  changeId: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
  actor: string;
};

export type AuditGroup = { changeId: string; at: string; actor: string; entries: AuditRow[] };

const FIELD_LABEL: Record<string, string> = {
  "customer.name": "Name",
  "customer.phone": "Phone",
  "customer.address": "Address",
  "customer.city": "City",
  "customer.note": "Order note",
  shipping: "Delivery charge",
  discount: "Discount",
  subtotal: "Items subtotal",
  total: "Total",
  status: "Status",
  "order.created": "Order created",
};
const MONEY_FIELDS = new Set(["shipping", "discount", "subtotal", "total"]);

export function describeAuditField(field: string): string {
  if (FIELD_LABEL[field]) return FIELD_LABEL[field];
  const item = /^item\.([^.]+)\.(quantity|added|removed)$/.exec(field);
  if (!item) return field;
  const [slug, variant] = item[1].split(":");
  const name = variant ? `${slug} (${variant})` : slug;
  if (item[2] === "quantity") return `Quantity of ${name}`;
  return `${item[2] === "added" ? "Added" : "Removed"} ${name}`;
}

export function formatAuditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "empty";
  if (field === "order.created" && typeof value === "object") {
    const v = value as { source?: string; total?: number };
    return `${v.source ?? "unknown source"}, ${formatPrice(Number(v.total ?? 0))}`;
  }
  if (MONEY_FIELDS.has(field)) return formatPrice(Number(value));
  return String(value);
}

/** Rows of one save share a change id. Input is newest first; output keeps that order. */
export function groupAudit(rows: AuditRow[]): AuditGroup[] {
  const groups: AuditGroup[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.changeId === row.changeId) last.entries.push(row);
    else groups.push({ changeId: row.changeId, at: row.at, actor: row.actor, entries: [row] });
  }
  return groups;
}
