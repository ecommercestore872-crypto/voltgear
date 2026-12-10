"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { adminFetch, AdminAuthError } from "@/components/admin/admin-fetch";
import { OrderItemsEditor } from "@/components/admin/order-items-editor";
import { ProductPicker } from "@/components/admin/product-picker";
import { useUnsavedChangesGuard } from "@/components/admin/use-unsaved-changes-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ORDER_SOURCES, type CatalogEntry, type OrderSource } from "@/lib/admin-order-edit-rules";
import {
  addProductToDraft,
  createDraftError,
  createDraftToBody,
  draftTotals,
  emptyDraft,
  setDraftLineVariant,
  type OrderDraft,
} from "@/lib/admin-order-editor-rules";
import { formatPrice } from "@/lib/utils";

const SOURCE_LABEL: Record<OrderSource, string> = {
  website: "Website",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook: "Facebook",
  phone: "Phone call",
  other: "Other",
};
// "website" is for checkout orders only.
const MANUAL_SOURCES = ORDER_SOURCES.filter((s) => s !== "website");

export function ManualOrderForm() {
  const router = useRouter();
  const [draft, setDraft] = useState<OrderDraft>(emptyDraft());
  const [source, setSource] = useState<OrderSource>("whatsapp");
  const [products, setProducts] = useState<Record<string, CatalogEntry>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  // One key per form. A retry of the same data after a network error returns the same order.
  const keyRef = useRef<string | null>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(emptyDraft());
  useUnsavedChangesGuard(dirty && !saving);

  const totals = draftTotals(draft);
  const itemsError = createDraftError(draft);
  const canSave = !saving && !itemsError && !totals.discountTooHigh;
  const set = <K extends keyof OrderDraft>(key: K, value: OrderDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current || !canSave) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    keyRef.current ??= crypto.randomUUID();
    try {
      const result = (await adminFetch("/api/admin/orders", {
        method: "POST",
        body: JSON.stringify(createDraftToBody(draft, source, keyRef.current)),
      })) as { orderId: string };
      router.push(`/admin/orders/${encodeURIComponent(result.orderId)}`);
    } catch (err) {
      if (err instanceof AdminAuthError) return;
      setError(err instanceof Error ? err.message : "Could not create the order.");
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="min-w-0 space-y-4" aria-label="New order">
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="min-w-0 space-y-3 rounded-lg border p-4">
          <h2 className="text-sm font-semibold">Customer</h2>
          <div className="space-y-1.5">
            <Label htmlFor="mo-source">Order came from</Label>
            <select
              id="mo-source"
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={source}
              onChange={(e) => setSource(e.target.value as OrderSource)}
            >
              {MANUAL_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mo-name">Name</Label>
            <Input id="mo-name" value={draft.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mo-phone">Phone</Label>
            <Input
              id="mo-phone"
              type="tel"
              inputMode="tel"
              value={draft.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="0300 1234567"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mo-address">Address</Label>
            <Textarea id="mo-address" rows={3} value={draft.address} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mo-city">City</Label>
            <Input id="mo-city" value={draft.city} onChange={(e) => set("city", e.target.value)} autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mo-note">Order note (optional)</Label>
            <Textarea id="mo-note" rows={2} value={draft.note} onChange={(e) => set("note", e.target.value)} />
          </div>
        </section>

        <section className="min-w-0 space-y-3 rounded-lg border p-4">
          <h2 className="text-sm font-semibold">Items</h2>
          <OrderItemsEditor
            items={draft.items}
            disabled={false}
            originalQuantity={() => 0}
            onQuantity={(index, quantity) =>
              setDraft((d) => ({ ...d, items: d.items.map((it, i) => (i === index ? { ...it, quantity } : it)) }))
            }
            onVariant={(index, variantKey) => {
              const product = products[draft.items[index].slug];
              if (product) setDraft((d) => setDraftLineVariant(d, index, variantKey, product, []));
            }}
            onRemove={(index) => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }))}
          />
          <div className="border-t pt-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Add a product (current price, stock is reduced)</p>
            <ProductPicker
              onAdd={(product, variantKey) => {
                setProducts((p) => ({ ...p, [product.slug]: product }));
                setDraft((d) => addProductToDraft(d, product, variantKey));
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 border-t pt-3">
            <div className="space-y-1.5">
              <Label htmlFor="mo-shipping">Delivery charge</Label>
              <Input
                id="mo-shipping"
                inputMode="decimal"
                value={draft.shipping}
                onChange={(e) => set("shipping", e.target.value.replace(/[^\d.]/g, ""))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mo-discount">Discount</Label>
              <Input
                id="mo-discount"
                inputMode="decimal"
                value={draft.discount}
                onChange={(e) => set("discount", e.target.value.replace(/[^\d.]/g, ""))}
                aria-invalid={totals.discountTooHigh}
              />
            </div>
          </div>
          {totals.discountTooHigh ? (
            <p className="text-sm text-destructive">Discount cannot be more than the items subtotal ({formatPrice(totals.subtotal)}).</p>
          ) : null}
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
          <p className="text-xs text-muted-foreground">Payment is cash on delivery. Manual orders do not send a Meta Purchase event.</p>
        </section>
      </div>

      {error ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="sticky bottom-0 z-10 -mx-4 border-t bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">
            <span className="text-muted-foreground">Total </span>
            <span className="font-semibold tabular-nums">{formatPrice(totals.total)}</span>
          </p>
          <Button type="submit" className="h-11 min-w-32" disabled={!canSave}>
            {saving ? "Creating..." : "Create order"}
          </Button>
        </div>
      </div>
    </form>
  );
}
