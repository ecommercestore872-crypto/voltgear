"use client";

import Link from "next/link";
import { useState } from "react";

import { adminFetch } from "@/components/admin/admin-fetch";
import { Button } from "@/components/ui/button";
import {
  WA_DEFAULT_KEY,
  WA_DEFAULT_TEMPLATE,
  WA_PLACEHOLDERS,
  buildWaMessage,
  type WaOrderInput,
  type WaTemplateRow,
} from "@/lib/whatsapp-confirm-rules";

const field = "w-full rounded-md border bg-background p-2 text-sm";

export function WhatsAppTemplates({
  initial,
  products,
  sample,
}: {
  initial: WaTemplateRow[];
  products: { slug: string; name: string }[];
  sample: WaOrderInput | null;
}) {
  const [rows, setRows] = useState(initial);
  const [key, setKey] = useState(WA_DEFAULT_KEY);
  const [msg, setMsg] = useState("");

  const current = rows.find((r) => r.product_slug === key);
  const [template, setTemplate] = useState(current?.template ?? (key === WA_DEFAULT_KEY ? WA_DEFAULT_TEMPLATE : ""));
  const [delivery, setDelivery] = useState(current?.delivery_time ?? "");
  const [note, setNote] = useState(current?.product_note ?? "");

  function pick(next: string) {
    const r = rows.find((x) => x.product_slug === next);
    setKey(next);
    setTemplate(r?.template ?? (next === WA_DEFAULT_KEY ? WA_DEFAULT_TEMPLATE : ""));
    setDelivery(r?.delivery_time ?? "");
    setNote(r?.product_note ?? "");
    setMsg("");
  }

  const draft: WaTemplateRow = { product_slug: key, template, delivery_time: delivery, product_note: note };
  const others = rows.filter((r) => r.product_slug !== key);
  // Preview as if this order contains the selected product (or its real items for the default).
  const previewOrder = sample
    ? key === WA_DEFAULT_KEY
      ? sample
      : { ...sample, items: [{ slug: key, name: products.find((p) => p.slug === key)?.name, quantity: 1 }] }
    : null;
  const preview = previewOrder ? buildWaMessage(previewOrder, [...others, draft]) : "No orders yet to preview.";

  async function save() {
    setMsg("Saving...");
    try {
      await adminFetch("/api/admin/whatsapp/templates", { method: "PUT", body: JSON.stringify(draft) });
      setRows([...others, draft]);
      setMsg("Saved.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not save.");
    }
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">WhatsApp message templates</h1>
        <Link href="/admin/whatsapp" className="text-sm underline">
          Back to orders
        </Link>
      </div>

      <label className="block text-sm font-medium">
        Template for
        <select className={`${field} mt-1`} value={key} onChange={(e) => pick(e.target.value)}>
          <option value={WA_DEFAULT_KEY}>Default (all products)</option>
          {products.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.name}
              {rows.some((r) => r.product_slug === p.slug) ? " *" : ""}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm font-medium">
        Message
        {key !== WA_DEFAULT_KEY && (
          <span className="font-normal text-muted-foreground"> (leave empty to use the default template)</span>
        )}
        <textarea className={`${field} mt-1 min-h-64 font-mono`} value={template} onChange={(e) => setTemplate(e.target.value)} />
      </label>
      <p className="break-words text-xs text-muted-foreground">
        Placeholders: {WA_PLACEHOLDERS.map((p) => `{${p}}`).join(" ")}
      </p>

      <label className="block text-sm font-medium">
        Delivery time (e.g. 2 to 4 working days)
        <input className={`${field} mt-1`} value={delivery} onChange={(e) => setDelivery(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">
        Product note (optional, used by {"{product_note}"})
        <textarea className={`${field} mt-1 min-h-20`} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <div className="flex items-center gap-3">
        <Button type="button" className="min-h-11" onClick={() => void save()}>
          Save
        </Button>
        <span className="text-sm">{msg}</span>
      </div>

      <div>
        <h2 className="mb-1 text-sm font-medium">
          Preview{sample ? ` (order #${sample.orderNumber}${key === WA_DEFAULT_KEY ? "" : ", this product only"})` : ""}
        </h2>
        <pre className="whitespace-pre-wrap break-words rounded-md border bg-muted/40 p-3 text-sm">{preview}</pre>
      </div>
    </div>
  );
}
