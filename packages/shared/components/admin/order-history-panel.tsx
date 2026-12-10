"use client";

import { useEffect, useState } from "react";

import { adminFetch } from "@/components/admin/admin-fetch";
import {
  describeAuditField,
  formatAuditValue,
  groupAudit,
  type AuditRow,
} from "@/lib/admin-order-history-rules";

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Karachi",
  });
}

/** What changed, old value, new value, who and when. Reloads after every save (version changes). */
export function OrderHistoryPanel({ orderId, version }: { orderId: string; version: number }) {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    adminFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/history`)
      .then((data: { history: AuditRow[] }) => {
        if (!cancelled) {
          setRows(data.history);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the change history.");
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, version]);

  const groups = rows ? groupAudit(rows) : [];

  return (
    <section className="min-w-0 rounded-lg border p-4" aria-label="Change history">
      <h2 className="text-sm font-semibold">Change history</h2>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      {!error && rows === null ? <p className="mt-3 text-sm text-muted-foreground">Loading...</p> : null}
      {rows && groups.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No edits have been recorded for this order yet.</p>
      ) : null}
      <ol className="mt-3 space-y-4">
        {groups.map((g) => (
          <li key={g.changeId} className="text-sm">
            <p className="text-xs text-muted-foreground">
              {formatWhen(g.at)} by <span className="font-medium text-foreground">{g.actor}</span>
            </p>
            <ul className="mt-1 space-y-1">
              {g.entries.map((e, i) => (
                <li key={`${e.field}-${i}`} className="break-words">
                  <span className="font-medium">{describeAuditField(e.field)}</span>
                  {e.field === "order.created" ? (
                    <span className="text-muted-foreground">: {formatAuditValue(e.field, e.newValue)}</span>
                  ) : (
                    <span className="text-muted-foreground">
                      : {formatAuditValue(e.field, e.oldValue)} <span aria-hidden>to</span> {formatAuditValue(e.field, e.newValue)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
