import {
  DEFAULT_BANNER_NOTES,
  GADGET_PRODUCT_BANNERS,
  type GadgetProductBanner,
} from "@/lib/gadget-product-banners";

/** Longest text that still fits the banner on a small phone. */
export const BANNER_TEXT_LIMITS = {
  eyebrow: 36,
  line1: 22,
  line2: 22,
  subtitle: 60,
  ctaLabel: 24,
  note: 20,
} as const;

export type BannerTextFields = {
  eyebrow: string;
  line1: string;
  line2: string;
  subtitle: string;
  ctaLabel: string;
};

export type BannerText = {
  banners: Record<string, BannerTextFields>;
  notes: [string, string];
};

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max).trim();
}

function defaultFields(banner: GadgetProductBanner): BannerTextFields {
  return {
    eyebrow: banner.eyebrow,
    line1: banner.headline[0],
    line2: banner.headline[1],
    subtitle: banner.subtitle,
    ctaLabel: banner.ctaLabel,
  };
}

/**
 * Full, safe banner text from whatever was saved. An empty banner field falls
 * back to its default; an empty note is allowed and hides that note.
 */
export function normalizeBannerText(raw: unknown): BannerText {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const saved =
    source.banners && typeof source.banners === "object"
      ? (source.banners as Record<string, Record<string, unknown> | undefined>)
      : {};
  const banners: Record<string, BannerTextFields> = {};
  for (const banner of GADGET_PRODUCT_BANNERS) {
    const fields = defaultFields(banner);
    for (const key of Object.keys(fields) as (keyof BannerTextFields)[]) {
      fields[key] =
        clean(saved[banner.id]?.[key], BANNER_TEXT_LIMITS[key]) || fields[key];
    }
    banners[banner.id] = fields;
  }
  const notes = Array.isArray(source.notes) ? source.notes : DEFAULT_BANNER_NOTES;
  return {
    banners,
    notes: [
      clean(notes[0], BANNER_TEXT_LIMITS.note),
      clean(notes[1], BANNER_TEXT_LIMITS.note),
    ],
  };
}

/** Banners and notes ready to render. */
export function applyBannerText(text: BannerText): {
  banners: GadgetProductBanner[];
  notes: string[];
} {
  return {
    banners: GADGET_PRODUCT_BANNERS.map((banner) => {
      const fields = text.banners[banner.id] ?? defaultFields(banner);
      return {
        ...banner,
        eyebrow: fields.eyebrow,
        headline: [fields.line1, fields.line2],
        subtitle: fields.subtitle,
        ctaLabel: fields.ctaLabel,
      };
    }),
    notes: [...new Set(text.notes.filter(Boolean))],
  };
}
