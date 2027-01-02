"use client";

import { useEffect, useState } from "react";

import { useCart, ORDER_NOTE_MAX_LENGTH } from "@/components/cart/cart-provider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Shows the note typed in the cart, so the shopper can check or change it. */
export function CheckoutOrderNoteField() {
  const { orderNote, setOrderNote } = useCart();
  const [show, setShow] = useState(false);

  // Stay open while the shopper edits or empties the note.
  useEffect(() => {
    if (orderNote) setShow(true);
  }, [orderNote]);

  if (!show) return null;
  return (
    <div className="min-w-0 space-y-1.5 sm:col-span-2">
      <Label htmlFor="checkout-order-note" className="text-xs font-bold sm:text-sm">
        Order note <span className="font-normal text-muted-foreground">(optional)</span>
      </Label>
      <Input
        id="checkout-order-note"
        maxLength={ORDER_NOTE_MAX_LENGTH}
        className="h-11 text-base"
        value={orderNote}
        onChange={(e) => setOrderNote(e.target.value)}
      />
    </div>
  );
}
