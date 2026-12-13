"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toExtras, type PdpExtras, type PdpPanel } from "@/lib/pdp-extras-rules";

import { adminFetch } from "./admin-fetch";
import { MediaField } from "./media-field";

const emptyPanel: PdpPanel = { enabled: true, image: "", heading: "", line: "" };

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input type="checkbox" className="h-5 w-5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function PdpExtrasForm({ products }: { products: { slug: string; name: string }[] }) {
  const [key, setKey] = useState("*");
  const [doc, setDoc] = useState<PdpExtras | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setDoc(null);
    setMessage("");
    adminFetch(`/api/admin/pdp-extras?key=${encodeURIComponent(key)}`)
      .then((json) => live && setDoc(json.extras ?? toExtras(null)))
      .catch((e) => live && setMessage(e.message));
    return () => {
      live = false;
    };
  }, [key]);

  const set = (patch: Partial<PdpExtras>) => setDoc((d) => (d ? { ...d, ...patch } : d));
  const setPanel = (i: number, patch: Partial<PdpPanel>) =>
    set({ panels: doc!.panels.map((p, n) => (n === i ? { ...p, ...patch } : p)) });

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      await adminFetch("/api/admin/pdp-extras", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, ...doc }),
      });
      setMessage("Saved. The product page updates within 10 minutes.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  const store = key === "*";
  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold">Product page extras</h1>
      <select className="h-11 w-full rounded-md border px-3 text-sm" value={key} onChange={(e) => setKey(e.target.value)}>
        <option value="*">Whole store (total order count)</option>
        {products.map((p) => (
          <option key={p.slug} value={p.slug}>
            {p.name}
          </option>
        ))}
      </select>

      {doc ? (
        <>
          <Toggle
            label={store ? "Show total store orders" : "Show delivered orders for this product (from 10)"}
            checked={doc.countEnabled}
            onChange={(countEnabled) => set({ countEnabled })}
          />
          {store ? (
            <div>
              <Label htmlFor="base">Starting number: real past orders that are not in this website</Label>
              <Input id="base" type="number" min={0} value={doc.baseCount} onChange={(e) => set({ baseCount: Number(e.target.value) })} />
              <p className="mt-1 text-xs text-muted-foreground">
                New website orders are added by themselves; cancelled ones drop out, so mark returned parcels as Cancelled. Changing this number starts counting again from now.
              </p>
            </div>
          ) : (
            <>
              <Toggle label="Show picture panels" checked={doc.panelsEnabled} onChange={(panelsEnabled) => set({ panelsEnabled })} />
              {doc.panels.map((panel, i) => (
                <div key={i} className="space-y-2 rounded-lg border p-3">
                  <Toggle label={`Panel ${i + 1} on`} checked={panel.enabled} onChange={(enabled) => setPanel(i, { enabled })} />
                  <MediaField keepFiles label="Photo" urls={panel.image ? [panel.image] : []} onChange={(urls) => setPanel(i, { image: urls[urls.length - 1] ?? "" })} />
                  <Input placeholder="Heading" maxLength={60} value={panel.heading} onChange={(e) => setPanel(i, { heading: e.target.value })} />
                  <Input placeholder="One line" maxLength={140} value={panel.line} onChange={(e) => setPanel(i, { line: e.target.value })} />
                  <Button type="button" variant="outline" onClick={() => set({ panels: doc.panels.filter((_, n) => n !== i) })}>
                    Remove panel
                  </Button>
                </div>
              ))}
              {doc.panels.length < 6 ? (
                <Button type="button" variant="outline" onClick={() => set({ panels: [...doc.panels, emptyPanel] })}>
                  Add panel
                </Button>
              ) : null}
            </>
          )}
          <Button type="button" disabled={busy} onClick={save}>
            {busy ? "Saving..." : "Save"}
          </Button>
        </>
      ) : null}
      {message ? <p role="status" className="text-sm">{message}</p> : null}
    </div>
  );
}
