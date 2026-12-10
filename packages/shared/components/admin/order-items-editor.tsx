"use client";

import { Minus, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DraftItem } from "@/lib/admin-order-editor-rules";
import { formatPrice } from "@/lib/utils";

/** Item cards with quantity steppers (44px targets), variant select and remove. */
export function OrderItemsEditor({
  items,
  disabled,
  originalQuantity,
  onQuantity,
  onVariant,
  onRemove,
}: {
  items: DraftItem[];
  disabled: boolean;
  /** Quantity already on the saved order for a line key, to judge stock. */
  originalQuantity: (item: DraftItem) => number;
  onQuantity: (index: number, quantity: number) => void;
  onVariant: (index: number, variantKey: string) => void;
  onRemove: (index: number) => void;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-destructive">An order needs at least one item. Add a product below.</p>;
  }
  return (
    <ul className="space-y-3">
      {items.map((item, index) => {
        const short =
          item.stock !== null && item.quantity > item.stock + originalQuantity(item);
        return (
          <li key={`${item.slug}|${item.variantKey ?? ""}`} className="rounded-lg border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatPrice(item.price)} each
                  {item.stock !== null ? ` · Stock ${item.stock}` : ""}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(item.price * item.quantity)}</p>
            </div>
            {item.variants.length > 0 ? (
              <select
                aria-label={`Variant for ${item.name}`}
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={item.variantKey ?? ""}
                disabled={disabled}
                onChange={(e) => onVariant(index, e.target.value)}
              >
                <option value="">No variant</option>
                {item.variants.map((v) => (
                  <option key={v.key} value={v.key}>
                    {v.name}
                  </option>
                ))}
              </select>
            ) : null}
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-11 p-0"
                  aria-label={`Decrease quantity of ${item.name}`}
                  disabled={disabled || item.quantity <= 1}
                  onClick={() => onQuantity(index, item.quantity - 1)}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <input
                  aria-label={`Quantity of ${item.name}`}
                  inputMode="numeric"
                  className="h-11 w-14 rounded-md border border-input bg-background text-center text-base tabular-nums"
                  value={item.quantity}
                  disabled={disabled}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, ""));
                    if (Number.isInteger(n) && n >= 1) onQuantity(index, n);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-11 p-0"
                  aria-label={`Increase quantity of ${item.name}`}
                  disabled={disabled}
                  onClick={() => onQuantity(index, item.quantity + 1)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <Button
                type="button"
                variant="ghost"
                className="h-11 gap-1 text-destructive"
                disabled={disabled}
                onClick={() => onRemove(index)}
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </Button>
            </div>
            {short ? <p className="mt-1 text-xs text-amber-700">Only {item.stock} in stock.</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
