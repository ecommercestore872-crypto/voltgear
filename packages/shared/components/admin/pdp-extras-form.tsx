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

export function PdpExtrasForm(props: { storeOn: boolean; products: { slug: string; name: string; countOn: boolean }[] }) {
  const [search, setSearch] = useState("");
  const [on, setOn] = useState(
    () => new Set([...(props.storeOn ? ["*"] : []), ...props.products.filter((p) => p.countOn).map((p) => p.slug)]),
  );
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
      setOn((prev) => {
        const next = new Set(prev);
        if (doc?.countEnabled) next.add(key);
        else next.delete(key);
        return next;
      });
      setMessage("Saved. The product page updates within 10 minutes.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  const store = key === "*";
  const all = [{ slug: "*", name: "Whole store (total order count)" }, ...props.products];
  const selectedName = all.find((p) => p.slug === key)?.name;
  const options = all.filter((p) => p.slug === "*" || p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold">Product page extras</h1>
      <div className="space-y-2">
        <Input type="search" aria-label="Search products" placeholder="Search product by name" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul className="max-h-72 overflow-y-auto rounded-md border">
          {options.map((o) => (
            <li key={o.slug}>
              <button
                type="button"
                aria-pressed={key === o.slug}
                onClick={() => setKey(o.slug)}
                className={`flex min-h-11 w-full items-center justify-between gap-3 border-b px-3 py-2 text-left text-sm ${key === o.slug ? "bg-black text-white" : ""}`}
              >
                <span>{o.name}</span>
                {on.has(o.slug) ? <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">Count ON</span> : null}
              </button>
            </li>
          ))}
        </ul>
        <p className="text-sm font-semibold">Editing: {selectedName}</p>
      </div>

      {doc ? (
        <>
          <Toggle
            label={store ? "Show total store orders" : "Show how many people bought this product (from 10)"}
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
              <div>
                <Label htmlFor="base">Your own number: real sales outside this website (WhatsApp, Instagram)</Label>
                <Input id="base" type="number" min={0} value={doc.baseCount || ""} placeholder="0" onChange={(e) => set({ baseCount: Number(e.target.value) })} />
                <p className="mt-1 text-xs text-muted-foreground">
                  Delivered website orders of this product are added to it by themselves. The page shows the total from 10.
                </p>
              </div>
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
