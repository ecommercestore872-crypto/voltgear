export type PdpPanel = { enabled: boolean; image: string; heading: string; line: string };
export type PdpExtras = {
  countEnabled: boolean;
  baseCount: number;
  countedSince: string | null;
  panelsEnabled: boolean;
  panels: PdpPanel[];
};
export const STORE_KEY = "*";
export const MIN_PRODUCT_COUNT = 10;

export function toExtras(row: Record<string, unknown> | null | undefined): PdpExtras {
  return {
    countEnabled: Boolean(row?.count_enabled),
    baseCount: Math.max(0, Math.floor(Number(row?.base_count) || 0)),
    countedSince: row?.counted_since ? String(row.counted_since) : null,
    panelsEnabled: Boolean(row?.panels_enabled),
    panels: cleanPanels(row?.panels),
  };
}

export function cleanPanels(value: unknown): PdpPanel[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 6).map((p) => {
    const image = String(p?.image ?? "").trim();
    return {
      enabled: Boolean(p?.enabled),
      image: image.startsWith("https://") ? image.slice(0, 500) : "",
      heading: String(p?.heading ?? "").trim().slice(0, 60),
      line: String(p?.line ?? "").trim().slice(0, 140),
    };
  });
}

/** A panel without a photo is never shown. */
export function visiblePanels(e: PdpExtras): PdpPanel[] {
  return e.panelsEnabled ? e.panels.filter((p) => p.enabled && p.image) : [];
}

/** "3 bought" reads badly, so a product count shows from 10. */
export function productCountToShow(delivered: number): number | null {
  return delivered >= MIN_PRODUCT_COUNT ? delivered : null;
}
