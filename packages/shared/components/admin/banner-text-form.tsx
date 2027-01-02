"use client";

import { useState } from "react";

import { AdminAuthError, adminFetch } from "@/components/admin/admin-fetch";
import { useUnsavedChangesGuard } from "@/components/admin/use-unsaved-changes-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BANNER_TEXT_LIMITS,
  normalizeBannerText,
  type BannerText,
  type BannerTextFields,
} from "@/lib/gadget-banner-text";
import {
  GADGET_PRODUCT_BANNERS,
  bannerImageSrc,
} from "@/lib/gadget-product-banners";

const SHOP_URL = "https://buyntryy.com";

const FIELDS: { key: keyof BannerTextFields; label: string; wide?: boolean }[] = [
  { key: "eyebrow", label: "Small line on top", wide: true },
  { key: "line1", label: "Headline, line 1 (white)" },
  { key: "line2", label: "Headline, line 2 (coloured)" },
  { key: "subtitle", label: "Short detail", wide: true },
  { key: "ctaLabel", label: "Button" },
];

/** `initial` is null when the saved text could not be read. */
export function BannerTextForm({ initial }: { initial: BannerText | null }) {
  const [saved, setSaved] = useState(() => initial ?? normalizeBannerText(null));
  const [text, setText] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify(text) !== JSON.stringify(saved);
  useUnsavedChangesGuard(dirty);

  if (!initial) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Banner text could not be loaded. Refresh the page and try again.
      </p>
    );
  }

  function setField(id: string, key: keyof BannerTextFields, value: string) {
    setMessage(null);
    setText((t) => ({
      ...t,
      banners: { ...t.banners, [id]: { ...t.banners[id]!, [key]: value } },
    }));
  }

  function setNote(index: 0 | 1, value: string) {
    setMessage(null);
    setText((t) => ({
      ...t,
      notes: index === 0 ? [value, t.notes[1]] : [t.notes[0], value],
    }));
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const json = await adminFetch("/api/admin/hero/banner-text", {
        method: "PATCH",
        body: JSON.stringify({ text }),
      });
      setSaved(json.text);
      setText(json.text);
      setMessage({ ok: true, text: "Saved. The homepage updates within a minute." });
    } catch (err) {
      if (err instanceof AdminAuthError) return;
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : "Could not save.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div>
        <h1 className="text-2xl font-semibold">Homepage banner text</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Keep it short. Leave a box empty to bring back its original text.
        </p>
      </div>

      {GADGET_PRODUCT_BANNERS.map((banner, i) => (
        <fieldset key={banner.id} className="rounded-lg border p-4">
          <legend className="px-1 text-sm font-semibold">Banner {i + 1}</legend>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${SHOP_URL}${bannerImageSrc(banner.image, "desktop", 1280)}`}
            alt={banner.imageAlt}
            loading="lazy"
            className="mb-4 aspect-[16/9] w-full max-w-xs rounded-md object-cover"
            style={{ background: banner.background }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {FIELDS.map(({ key, label, wide }) => {
              const id = `${banner.id}-${key}`;
              const value = text.banners[banner.id]![key];
              return (
                <div key={key} className={`space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
                  <Label htmlFor={id}>{label}</Label>
                  <Input
                    id={id}
                    value={value}
                    maxLength={BANNER_TEXT_LIMITS[key]}
                    onChange={(event) => setField(banner.id, key, event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    {value.length} / {BANNER_TEXT_LIMITS[key]}
                  </p>
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      <fieldset className="rounded-lg border p-4">
        <legend className="px-1 text-sm font-semibold">
          Small notes under every banner
        </legend>
        <p className="mb-3 text-xs text-muted-foreground">
          Leave a note empty to hide it.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([0, 1] as const).map((n) => (
            <div key={n} className="space-y-1.5">
              <Label htmlFor={`banner-note-${n}`}>Note {n + 1}</Label>
              <Input
                id={`banner-note-${n}`}
                value={text.notes[n]}
                maxLength={BANNER_TEXT_LIMITS.note}
                onChange={(event) => setNote(n, event.target.value)}
              />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || !dirty}>
          {busy ? "Saving..." : "Save banner text"}
        </Button>
        {message ? (
          <p
            role={message.ok ? "status" : "alert"}
            className={`text-sm ${message.ok ? "text-green-700" : "text-destructive"}`}
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </form>
  );
}
