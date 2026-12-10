"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { adminFetch, AdminAuthError } from "@/components/admin/admin-fetch";
import { OrderItemsEditor } from "@/components/admin/order-items-editor";
import { ProductPicker } from "@/components/admin/product-picker";
import { useUnsavedChangesGuard } from "@/components/admin/use-unsaved-changes-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isOrderLocked, promoWarning, type CatalogEntry, type OrderEditState } from "@/lib/admin-order-edit-rules";
import {
  addProductToDraft,
  draftFromState,
  draftItemsChanged,
  draftToRequest,
  draftTotals,
  setDraftLineVariant,
  type DraftItem,
  type OrderDraft,
} from "@/lib/admin-order-editor-rules";
import type { OrderStatus } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

const STATUS_LABEL: Record<string, string> = {
  new: "New",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
};
const FORWARD: OrderStatus[] = ["new", "processing", "shipped", "delivered"];

/** One-screen order editor: customer, items, amounts and a sticky Save bar. */
export function OrderEditor({
  state,
  catalog,
  onSaved,
}: {
  state: OrderEditState;
  catalog: Record<string, CatalogEntry>;
  onSaved: (warnings: string[]) => void;
}) {
  const router = useRouter();
  const locked = isOrderLocked(state);
  const initial = useMemo(() => draftFromState(state, catalog), [state, catalog]);
  const [draft, setDraft] = useState<OrderDraft>(initial);
  const [products, setProducts] = useState<Record<string, CatalogEntry>>(catalog);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const inFlight = useRef(false);

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  useUnsavedChangesGuard(dirty);

  const totals = draftTotals(draft);
  const itemsChanged = draftItemsChanged(draft, state.items);
  const promo = promoWarning(state.promoCode, itemsChanged);
  const noItems = draft.items.length === 0;
  const canSave = dirty && !saving && !totals.discountTooHigh && (locked || !noItems);

  const set = <K extends keyof OrderDraft>(key: K, value: OrderDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const originalQuantity = (item: DraftItem) =>
    state.items.find((o) => o.slug === item.slug && (o.variantKey ?? "") === (item.variantKey ?? ""))?.quantity ?? 0;

  const statusOptions = FORWARD.slice(FORWARD.indexOf(state.status === "cancelled" ? "new" : state.status));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current || !canSave) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    setStale(false);
    try {
      const result = (await adminFetch(`/api/admin/orders/${encodeURIComponent(state.orderId)}`, {
        method: "PATCH",
        body: JSON.stringify(draftToRequest(draft, state.version, state.status)),
      })) as { warnings?: string[] };
      onSaved(result.warnings ?? []);
      router.refresh();
    } catch (err) {
      if (err instanceof AdminAuthError) return;
      const message = err instanceof Error ? err.message : "Could not save the order.";
      setStale(/changed since you opened it/i.test(message));
      setError(message);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="min-w-0 space-y-4 xl:col-span-2" aria-label="Edit order">
      {locked ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          This order is booked with PostEx, shipped, delivered or cancelled. Customer details, items and amounts are
          locked. You can still edit the note.
        </p>
      ) : null}
      {promo ? (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {promo}
        </p>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="min-w-0 space-y-3 rounded-lg border p-4">
          <h2 className="text-sm font-semibold">Customer</h2>
          <div className="space-y-1.5">
            <Label htmlFor="oe-name">Name</Label>
            <Input id="oe-name" value={draft.name} disabled={locked} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="oe-phone">Phone</Label>
            <Input
              id="oe-phone"
              type="tel"
              inputMode="tel"
              value={draft.phone}
              disabled={locked}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="0300 1234567"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="oe-address">Address</Label>
            <Textarea id="oe-address" rows={3} value={draft.address} disabled={locked} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="oe-city">City</Label>
            <Input id="oe-city" value={draft.city} disabled={locked} onChange={(e) => set("city", e.target.value)} autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="oe-note">Order note</Label>
            <Textarea id="oe-note" rows={2} value={draft.note} onChange={(e) => set("note", e.target.value)} />
          </div>
        </section>

        <section className="min-w-0 space-y-3 rounded-lg border p-4">
          <h2 className="text-sm font-semibold">Items</h2>
          <OrderItemsEditor
            items={draft.items}
            disabled={locked}
            originalQuantity={originalQuantity}
            onQuantity={(index, quantity) =>
              setDraft((d) => ({ ...d, items: d.items.map((it, i) => (i === index ? { ...it, quantity } : it)) }))
            }
            onVariant={(index, variantKey) => {
              const line = draft.items[index];
              const product = products[line.slug];
              if (product) setDraft((d) => setDraftLineVariant(d, index, variantKey, product, state.items));
            }}
            onRemove={(index) => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }))}
          />
          {!locked ? (
            <div className="border-t pt-3">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Add a product (current price)</p>
              <ProductPicker
                onAdd={(product, variantKey) => {
                  setProducts((p) => ({ ...p, [product.slug]: product }));
                  setDraft((d) => addProductToDraft(d, product, variantKey, state.items));
                }}
              />
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 border-t pt-3">
            <div className="space-y-1.5">
              <Label htmlFor="oe-shipping">Delivery charge</Label>
              <Input
                id="oe-shipping"
                inputMode="decimal"
                value={draft.shipping}
                disabled={locked}
                onChange={(e) => set("shipping", e.target.value.replace(/[^\d.]/g, ""))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="oe-discount">Discount</Label>
              <Input
                id="oe-discount"
                inputMode="decimal"
                value={draft.discount}
                disabled={locked}
                onChange={(e) => set("discount", e.target.value.replace(/[^\d.]/g, ""))}
                aria-invalid={totals.discountTooHigh}
              />
            </div>
          </div>
          {totals.discountTooHigh ? (
            <p className="text-sm text-destructive">Discount cannot be more than the items subtotal ({formatPrice(totals.subtotal)}).</p>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="oe-status">Status</Label>
            <select
              id="oe-status"
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={draft.status}
              disabled={locked}
              onChange={(e) => set("status", e.target.value as OrderStatus)}
            >
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Changing status here does not email the customer. To cancel or notify, use Update status below.
            </p>
          </div>

          <dl className="space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatPrice(totals.subtotal)}</dd>
            </div>
            <div className="flex justify-between font-semibold">
              <dt>Total (server confirms on save)</dt>
              <dd className="tabular-nums">{formatPrice(totals.total)}</dd>
            </div>
          </dl>
        </section>
      </div>

      {error ? (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <p>{error}</p>
          {stale ? (
            <Button type="button" variant="outline" className="mt-2 h-11" onClick={() => router.refresh()}>
              Reload latest order
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="sticky bottom-0 z-10 -mx-4 border-t bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">
            <span className="text-muted-foreground">Total </span>
            <span className="font-semibold tabular-nums">{formatPrice(totals.total)}</span>
          </p>
          <Button type="submit" className="h-11 min-w-32" disabled={!canSave}>
            {saving ? "Saving..." : dirty ? "Save changes" : "No changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}
