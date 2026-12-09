"use client";

import Link from "next/link";
import { useState } from "react";

import { adminFetch } from "@/components/admin/admin-fetch";
import { ORDER_DATE_OPTIONS, orderAgeLabel, type OrderDateRange } from "@/lib/order-date-filter";
import { Button } from "@/components/ui/button";
import type { WaFilter, WaOrderRow } from "@/lib/db/admin-whatsapp-store";
import type { WaManualStatus } from "@/lib/whatsapp-confirm-rules";

const TABS: { key: WaFilter; label: string }[] = [
  { key: "new", label: "New" },
  { key: "message_sent", label: "Message sent" },
  { key: "confirmed", label: "Confirmed" },
  { key: "cancelled", label: "Cancelled" },
];

const LABEL: Record<WaManualStatus, string> = {
  message_sent: "Message sent",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

function href(filter: WaFilter, range: OrderDateRange, showAll: boolean) {
  const p = new URLSearchParams({ filter, days: range });
  if (showAll) p.set("all", "1");
  return `/admin/whatsapp?${p.toString()}`;
}

export function WhatsAppOrders({
  orders,
  counts,
  active,
  range,
  showAll,
}: {
  orders: WaOrderRow[];
  counts: Record<WaFilter, number>;
  active: WaFilter;
  range: OrderDateRange;
  showAll: boolean;
}) {
  const [rows, setRows] = useState(orders);
  const [warn, setWarn] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function mark(id: string, status: WaManualStatus | null, onlyIfNew = false) {
    setErr(null);
    try {
      await adminFetch(`/api/admin/whatsapp/orders/${encodeURIComponent(id)}`, {
        method: "POST",
        body: JSON.stringify({ status, onlyIfNew }),
      });
      setRows((rs) =>
        rs.map((r) =>
          r.id !== id || (onlyIfNew && r.waStatus)
            ? r
            : { ...r, waStatus: status, waAt: status ? new Date().toISOString() : null },
        ),
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save.");
    }
  }

  function openWhatsApp(r: WaOrderRow) {
    if (!r.link) {
      setWarn(`Order ${r.orderNumber}: phone number "${r.phone}" is not a valid Pakistani mobile number.`);
      return;
    }
    setWarn(null);
    window.open(r.link, "_blank", "noopener");
    void mark(r.id, "message_sent", true);
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">WhatsApp confirmation</h1>
        <Link href="/admin/whatsapp/templates" className="text-sm underline">
          Message templates
        </Link>
      </div>

      <nav className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key, range, showAll)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              active === t.key ? "bg-foreground text-background" : "bg-background"
            }`}
          >
            {t.label} ({counts[t.key]})
          </Link>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        {ORDER_DATE_OPTIONS.map((o) => (
          <Link
            key={o.value}
            href={href(active, o.value, showAll)}
            className={`rounded-md border px-2.5 py-1 text-xs ${
              range === o.value ? "bg-foreground text-background" : "bg-background"
            }`}
          >
            {o.label}
          </Link>
        ))}
      </div>
      <Link href={href(active, range, !showAll)} className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" readOnly checked={showAll} className="h-4 w-4" />
        Show all statuses
      </Link>

      {warn && <p className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">{warn}</p>}
      {err && <p className="rounded-md border border-red-400 bg-red-50 p-3 text-sm text-red-900">{err}</p>}

      {rows.length === 0 && <p className="text-sm text-muted-foreground">No orders here.</p>}

      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-semibold">#{r.orderNumber}</span>
              <span className="text-muted-foreground">
                {new Date(r.createdAt).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}
              </span>
            </div>
            <div
              className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-medium ${
                r.ageDays >= 2 ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"
              }`}
            >
              {orderAgeLabel(r.ageDays)}
            </div>
            {showAll && r.orderStatus !== "new" && (
              <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs">Order status: {r.orderStatus}</span>
            )}
            <div className="mt-1">
              {r.name} - {r.phone} - {r.city}
            </div>
            <div className="mt-1 break-words">
              {r.products} (qty {r.quantity})
            </div>
            <div className="mt-1 font-medium">Rs {Math.round(r.total).toLocaleString("en-US")}</div>
            {r.waStatus && (
              <div className="mt-1 text-xs text-muted-foreground">
                {LABEL[r.waStatus]}
                {r.waAt ? `, ${new Date(r.waAt).toLocaleString("en-PK")}` : ""}
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" onClick={() => openWhatsApp(r)} className="min-h-11">
                WhatsApp
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={r.waStatus === "confirmed"}
                onClick={() => void mark(r.id, "confirmed")}
              >
                Confirmed
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={r.waStatus === "cancelled"}
                onClick={() => void mark(r.id, "cancelled")}
              >
                Cancelled
              </Button>
              {r.waStatus && (
                <Button type="button" variant="ghost" className="min-h-11" onClick={() => void mark(r.id, null)}>
                  Undo
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
