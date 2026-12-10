import { round2, type CreateRequest, type OrderSource, type CatalogEntry, type CatalogVariant, type EditItem, type EditRequest, type OrderEditState } from "@/lib/admin-order-edit-rules";
import type { OrderStatus } from "@/lib/types";

/** What the form holds while the admin types. Prices here are for display only. */
export type DraftItem = {
  slug: string;
  name: string;
  variantKey?: string;
  variantName?: string;
  price: number;
  quantity: number;
  variants: CatalogVariant[];
  /** null when stock is not tracked for the product. */
  stock: number | null;
};

export type OrderDraft = {
  name: string;
  phone: string;
  address: string;
  city: string;
  note: string;
  shipping: string;
  discount: string;
  status: OrderStatus;
  items: DraftItem[];
};

const keyOf = (i: { slug: string; variantKey?: string }) => `${i.slug}|${i.variantKey ?? ""}`;
const money = (v: string) => (v.trim() === "" ? 0 : Number(v));

export function draftFromState(state: OrderEditState, catalog: Record<string, CatalogEntry>): OrderDraft {
  return {
    name: state.customer.name ?? "",
    phone: state.customer.phone ?? "",
    address: state.customer.address ?? "",
    city: state.customer.city ?? "",
    note: state.customer.note ?? "",
    shipping: String(state.shipping),
    discount: String(state.discount),
    status: state.status,
    items: state.items.map((i) => ({
      slug: i.slug,
      name: i.name,
      ...(i.variantKey ? { variantKey: i.variantKey } : {}),
      ...(i.variantName ? { variantName: i.variantName } : {}),
      price: i.price,
      quantity: i.quantity,
      variants: catalog[i.slug]?.variants ?? [],
      stock: catalog[i.slug]?.quantity ?? null,
    })),
  };
}

/** Only ids, quantities, money fields and the version leave the browser. */
export function draftToRequest(draft: OrderDraft, expectedVersion: number, originalStatus?: OrderStatus): EditRequest {
  return {
    expectedVersion,
    customer: { name: draft.name, phone: draft.phone, address: draft.address, city: draft.city, note: draft.note },
    items: draft.items.map((i) => ({
      slug: i.slug,
      ...(i.variantKey ? { variantKey: i.variantKey } : {}),
      quantity: i.quantity,
    })),
    shipping: money(draft.shipping),
    discount: money(draft.discount),
    ...(originalStatus && draft.status !== originalStatus ? { status: draft.status } : {}),
  };
}

export function draftTotals(draft: OrderDraft): { subtotal: number; total: number; discountTooHigh: boolean } {
  const subtotal = round2(draft.items.reduce((s, i) => s + i.price * i.quantity, 0));
  const shipping = money(draft.shipping);
  const discount = money(draft.discount);
  return { subtotal, total: round2(subtotal + shipping - discount), discountTooHigh: discount > subtotal };
}

function priceFor(
  slug: string,
  variantKey: string | undefined,
  product: CatalogEntry,
  original: EditItem[],
): number {
  const saved = original.find((o) => keyOf(o) === keyOf({ slug, variantKey }));
  if (saved) return saved.price;
  const variant = variantKey ? product.variants.find((v) => v.key === variantKey) : undefined;
  return variant?.price ?? product.price;
}

function mergeOrPush(items: DraftItem[], next: DraftItem): DraftItem[] {
  const at = items.findIndex((i) => keyOf(i) === keyOf(next));
  if (at === -1) return [...items, next];
  return items.map((i, idx) => (idx === at ? { ...i, quantity: i.quantity + next.quantity } : i));
}

export function addProductToDraft(
  draft: OrderDraft,
  product: CatalogEntry,
  variantKey?: string,
  original: EditItem[] = [],
): OrderDraft {
  const variant = variantKey ? product.variants.find((v) => v.key === variantKey) : undefined;
  const item: DraftItem = {
    slug: product.slug,
    name: product.name,
    ...(variant ? { variantKey: variant.key, variantName: variant.name } : {}),
    price: priceFor(product.slug, variant?.key, product, original),
    quantity: 1,
    variants: product.variants,
    stock: product.quantity,
  };
  return { ...draft, items: mergeOrPush(draft.items, item) };
}

export function setDraftLineVariant(
  draft: OrderDraft,
  index: number,
  variantKey: string,
  product: CatalogEntry,
  original: EditItem[],
): OrderDraft {
  const line = draft.items[index];
  if (!line) return draft;
  const variant = variantKey ? product.variants.find((v) => v.key === variantKey) : undefined;
  const moved: DraftItem = {
    ...line,
    variantKey: variant?.key,
    variantName: variant?.name,
    price: priceFor(line.slug, variant?.key, product, original),
  };
  if (!variant) {
    delete moved.variantKey;
    delete moved.variantName;
  }
  const rest = draft.items.filter((_, i) => i !== index);
  const target = rest.findIndex((i) => keyOf(i) === keyOf(moved));
  if (target === -1) {
    const items = [...draft.items];
    items[index] = moved;
    return { ...draft, items };
  }
  return { ...draft, items: rest.map((i, idx) => (idx === target ? { ...i, quantity: i.quantity + moved.quantity } : i)) };
}

export function draftItemsChanged(draft: OrderDraft, original: EditItem[]): boolean {
  const have = new Map(original.map((i) => [keyOf(i), i.quantity]));
  if (draft.items.length !== have.size) return true;
  return draft.items.some((i) => have.get(keyOf(i)) !== i.quantity);
}

export function emptyDraft(): OrderDraft {
  return { name: "", phone: "", address: "", city: "", note: "", shipping: "0", discount: "0", status: "new", items: [] };
}

export function createDraftError(draft: OrderDraft): string | null {
  return draft.items.length === 0 ? "Add at least one item." : null;
}

/** Body for POST /api/admin/orders: source, key, ids and quantities only. */
export function createDraftToBody(
  draft: OrderDraft,
  source: OrderSource,
  idempotencyKey: string,
): CreateRequest & { idempotencyKey: string } {
  const req = draftToRequest(draft, 0);
  return {
    source,
    customer: req.customer,
    items: req.items,
    shipping: req.shipping,
    discount: req.discount,
    idempotencyKey,
  };
}
