"use client";

import { Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { adminFetch } from "@/components/admin/admin-fetch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CatalogEntry } from "@/lib/admin-order-edit-rules";
import { formatPrice } from "@/lib/utils";

/** Search published products and add one (with a variant if it has any) to an order. */
export function ProductPicker({
  onAdd,
}: {
  onAdd: (product: CatalogEntry, variantKey?: string) => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CatalogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [variantFor, setVariantFor] = useState<Record<string, string>>({});

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      setError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = (await adminFetch(`/api/admin/products/search?q=${encodeURIComponent(term)}`)) as {
          products: CatalogEntry[];
        };
        if (!cancelled) {
          setResults(data.products);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Search failed.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search product by name or SKU"
          className="pl-9"
          aria-label="Search products to add"
        />
      </div>
      {loading ? <p className="text-xs text-muted-foreground">Searching...</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {q.trim().length >= 2 && !loading && !error && results.length === 0 ? (
        <p className="text-xs text-muted-foreground">No published product matches.</p>
      ) : null}
      <ul className="space-y-2">
        {results.map((p) => {
          const chosen = variantFor[p.slug] ?? "";
          const needsVariant = p.variants.length > 0 && !chosen;
          const outOfStock = p.quantity !== null && p.quantity <= 0;
          return (
            <li key={p.slug} className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatPrice(p.price)}
                  {p.quantity !== null ? ` · Stock ${p.quantity}` : ""}
                </p>
              </div>
              {p.variants.length > 0 ? (
                <select
                  aria-label={`Variant for ${p.name}`}
                  className="h-11 rounded-md border border-input bg-background px-2 text-sm"
                  value={chosen}
                  onChange={(e) => setVariantFor((prev) => ({ ...prev, [p.slug]: e.target.value }))}
                >
                  <option value="">Choose variant</option>
                  {p.variants.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.name}
                      {v.price != null ? ` (${formatPrice(v.price)})` : ""}
                    </option>
                  ))}
                </select>
              ) : null}
              <Button
                type="button"
                variant="outline"
                className="h-11 gap-1"
                disabled={needsVariant || outOfStock}
                onClick={() => onAdd(p, chosen || undefined)}
              >
                <Plus className="h-4 w-4" />
                {outOfStock ? "Out of stock" : "Add"}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
