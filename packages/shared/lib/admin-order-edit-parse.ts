import { ORDER_SOURCES, type CreateRequest, type EditRequest, type OrderSource } from "@/lib/admin-order-edit-rules";
import type { OrderStatus } from "@/lib/types";

const STATUSES: OrderStatus[] = ["new", "processing", "shipped", "delivered", "cancelled"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isMoney = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function parseCustomer(v: unknown): EditRequest["customer"] | null {
  if (!isObject(v)) return null;
  for (const key of ["name", "phone", "address", "city"] as const) {
    if (typeof v[key] !== "string") return null;
  }
  if (v.note !== undefined && typeof v.note !== "string") return null;
  return {
    name: v.name as string,
    phone: v.phone as string,
    address: v.address as string,
    city: v.city as string,
    ...(v.note === undefined ? {} : { note: v.note as string }),
  };
}

function parseItems(v: unknown): EditRequest["items"] | null {
  if (!Array.isArray(v)) return null;
  const out: EditRequest["items"] = [];
  for (const raw of v) {
    if (!isObject(raw) || typeof raw.slug !== "string" || typeof raw.quantity !== "number") return null;
    if (raw.variantKey !== undefined && raw.variantKey !== null && typeof raw.variantKey !== "string") return null;
    out.push({
      slug: raw.slug,
      ...(typeof raw.variantKey === "string" && raw.variantKey ? { variantKey: raw.variantKey } : {}),
      quantity: raw.quantity,
    });
  }
  return out;
}

/** Keeps only the fields the browser is allowed to send. Prices and totals are never read. */
export function parseEditBody(body: unknown): EditRequest | null {
  if (!isObject(body)) return null;
  if (typeof body.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion)) return null;
  const customer = parseCustomer(body.customer);
  const items = parseItems(body.items);
  if (!customer || !items) return null;
  if (!isMoney(body.shipping) || !isMoney(body.discount)) return null;
  let status: OrderStatus | undefined;
  if (body.status !== undefined && body.status !== null) {
    if (typeof body.status !== "string" || !STATUSES.includes(body.status as OrderStatus)) return null;
    status = body.status as OrderStatus;
  }
  return {
    expectedVersion: body.expectedVersion,
    customer,
    items,
    shipping: body.shipping,
    discount: body.discount,
    ...(status ? { status } : {}),
  };
}

export function parseCreateBody(body: unknown): { req: CreateRequest; idempotencyKey: string } | null {
  if (!isObject(body)) return null;
  if (typeof body.source !== "string" || !ORDER_SOURCES.includes(body.source as OrderSource)) return null;
  if (typeof body.idempotencyKey !== "string") return null;
  const idempotencyKey = body.idempotencyKey.trim();
  if (idempotencyKey.length < 8 || idempotencyKey.length > 80) return null;
  const customer = parseCustomer(body.customer);
  const items = parseItems(body.items);
  if (!customer || !items) return null;
  if (!isMoney(body.shipping) || !isMoney(body.discount)) return null;
  return {
    req: { source: body.source as OrderSource, customer, items, shipping: body.shipping, discount: body.discount },
    idempotencyKey,
  };
}
