"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Gift,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Truck,
} from "lucide-react";

import { dispatchAddToCartEffect } from "@/components/effects/cart-effects";
import { useCart } from "@/components/cart/cart-provider";
import { gadgetImageSrc } from "@/lib/gadget-image";
import { deliveryEstimate } from "@/lib/delivery-estimate";
import { salePercent } from "@/components/gadget/gadget-sale";
import { PRODUCT_IMAGE } from "@/lib/product-image";
import { GadgetProductWatchLinks } from "@/components/gadget/gadget-product-watch-links";
import { VariantAxisPickers } from "@/components/product/variant-axis-pickers";
import { getVariantStockState } from "@/lib/stock";
import type { ApprovedReviewStats } from "@/lib/product-review-stats";
import { DELIVERY_TIME_TEXT, type PublicSiteConfig } from "@/lib/site-config";
import { GadgetPdpTrustRow } from "@/components/gadget/gadget-pdp-trust-row";
import type { Product, ProductVariant } from "@/lib/types";
import { SaleCountdown } from "@/components/sections/urgency-ticker";
import { isPurchasablePrice } from "@/lib/product-price-rules";
import { cn, formatPrice } from "@/lib/utils";
import { imageUrl } from "@/lib/sanity/image";
import { useOptionalGadgetPdpVariantImage } from "@/components/gadget/gadget-pdp-variant-context";
import {
  axesEnabled,
  canSubmitVariantSelection,
  colorImageForKey,
  comboVariantKey,
  initialAxisSelection,
} from "@/lib/variant-options-rules";

function defaultVariant(product: Product): ProductVariant | null {
  const variants = product.variants ?? [];
  if (!variants.length) return null;
  return variants.find((v) => v.isDefault) ?? variants[0];
}

export function GadgetBuyBox({
  product,
  config,
  reviewStats,
  syncGalleryVariant = false,
  bought,
  storeOrders,
}: {
  product: Product;
  config: PublicSiteConfig;
  /** Admin-approved customer reviews (live count + average). */
  reviewStats?: ApprovedReviewStats | null;
  /** Push selected variant image to `GadgetPdpVariantProvider` gallery column. */
  syncGalleryVariant?: boolean;
  /** Delivered orders of this product; null when off or below 10. */
  bought?: number | null;
  storeOrders?: number | null;
}) {
  const galleryVariant = useOptionalGadgetPdpVariantImage();
  const router = useRouter();
  const { addItem, openCart } = useCart();
  const axesOn = axesEnabled(product);
  const [colorKey, setColorKey] = useState<string | null>(() =>
    initialAxisSelection(product.colorOptions),
  );
  const [sizeKey, setSizeKey] = useState<string | null>(() =>
    initialAxisSelection(product.sizeOptions),
  );
  const [legacyVariant, setLegacyVariant] = useState<ProductVariant | null>(
    () => (axesOn ? null : defaultVariant(product)),
  );
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  // Filled after mount so the cached page never shows yesterday's dates.
  const [eta, setEta] = useState<string | null>(null);
  useEffect(() => setEta(deliveryEstimate(Date.now())), []);
  const [selectedAddonKeys, setSelectedAddonKeys] = useState<Set<number>>(
    new Set(),
  );
  const btnRef = useRef<HTMLButtonElement>(null);
  const [showStickyCta, setShowStickyCta] = useState(false);
  const selectedKey = axesOn
    ? comboVariantKey(colorKey, sizeKey)
    : legacyVariant?._key;
  const variant = axesOn
    ? ((product.variants ?? []).find((v) => v._key === selectedKey) ?? null)
    : legacyVariant;
  const hasVariants = (product.variants?.length ?? 0) > 0;
  const selectionReady = axesOn
    ? canSubmitVariantSelection(product, colorKey, sizeKey)
    : !hasVariants || Boolean(variant);
  const stock = getVariantStockState(product, variant);
  const outOfStock = stock.soldOut;
  const price = axesOn ? product.price : (variant?.price ?? product.price);
  const priceValid = isPurchasablePrice(price);
  const compareAtPrice = axesOn
    ? product.compareAtPrice
    : (variant?.compareAtPrice ?? product.compareAtPrice);
  const colorPhoto = axesOn
    ? colorImageForKey(product.colorOptions, colorKey)
    : variant?.image;
  const off = salePercent(price, compareAtPrice);
  const activeAddons = (product.addons ?? []).filter((_, i) =>
    selectedAddonKeys.has(i),
  );
  const addonTotal = activeAddons.reduce((sum, a) => sum + (a.price ?? 0), 0);
  const displayPrice = price + addonTotal;

  useEffect(() => {
    const el = btnRef.current;
    if (!el || outOfStock) {
      setShowStickyCta(false);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyCta(!entry.isIntersecting);
      },
      { root: null, threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [outOfStock, selectionReady]);

  const reviewCount = reviewStats?.count ?? 0;
  const rating = reviewStats?.averageRating ?? 0;
  const showLiveReviews = reviewCount > 0 && rating > 0;
  const itemImage = colorPhoto
    ? imageUrl(colorPhoto, { w: PRODUCT_IMAGE.thumb })
    : gadgetImageSrc(product, PRODUCT_IMAGE.thumb) || undefined;
  const variantImage = useMemo(
    () =>
      colorPhoto
        ? {
            src: imageUrl(colorPhoto, { w: PRODUCT_IMAGE.pdpMobileMain }),
            thumb: imageUrl(colorPhoto, { w: PRODUCT_IMAGE.thumb }),
            alt: `${product.name}${variant?.name ? ` — ${variant.name}` : ""}`,
          }
        : null,
    [colorPhoto, product.name, variant?.name],
  );

  useEffect(() => {
    if (!syncGalleryVariant || !galleryVariant) return;
    galleryVariant.setVariantImage(variantImage);
  }, [syncGalleryVariant, galleryVariant, variantImage]);

  function scrollToOptions() {
    document.getElementById("gadget-buy-options")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  function scrollToDetails() {
    document.getElementById("product-details")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function handleAdd(open = true, event?: React.MouseEvent<HTMLButtonElement>) {
    if (outOfStock || !selectionReady || !priceValid) return;
    addItem(
      {
        slug: product.slug,
        name: product.name,
        price: displayPrice,
        image: itemImage,
        productId: product._id,
        freeShipping: Boolean(product.freeShipping),
        ...(product.sku ? { sku: product.sku } : {}),
        ...(variant && hasVariants
          ? {
              variantKey: variant._key,
              variantName: variant.name,
              ...(variant.sku ? { variantSku: variant.sku } : {}),
            }
          : {}),
        ...(activeAddons.length > 0
          ? {
              variantName: [
                variant && hasVariants ? variant.name : null,
                `Add-ons: ${activeAddons.map((a) => `${a.name} (+${formatPrice(a.price)})`).join(", ")}`,
              ]
                .filter(Boolean)
                .join(" · "),
            }
          : {}),
      },
      quantity,
    );
    // The cart drawer covers the screen, so confetti only runs when it stays closed.
    const btn = event?.currentTarget || btnRef.current;
    if (btn && !open) {
      const r = btn.getBoundingClientRect();
      dispatchAddToCartEffect(null, r.left + r.width / 2, r.top);
    }
    setAdded(true);
    // Let the button respond first; render the drawer and warm checkout right after.
    if (open) startTransition(() => openCart());
    window.setTimeout(() => router.prefetch("/checkout"), 600);
    window.setTimeout(() => setAdded(false), 1600);
  }

  const infoColumn = (
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--g-sage)]">
              {product.category.replace(/-/g, " ")}
              {product.badge ? ` · ${product.badge}` : ""}
            </p>
            {outOfStock ? (
              <span className="rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-sm">
                OUT OF STOCK
              </span>
            ) : null}
          </div>
          <h1 className="gadget-display mt-2 text-[1.6rem] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--g-charcoal)] sm:text-[2.6rem]">
            {product.name}
          </h1>

          {showLiveReviews ? (
            <a
              href="#reviews"
              className="mt-3 inline-flex flex-wrap items-center gap-3 rounded-lg transition-opacity hover:opacity-90"
            >
              <div
                className="flex items-center gap-1"
                aria-label={`Rated ${rating.toFixed(1)} of 5`}
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${
                      i < Math.round(rating)
                        ? "fill-amber-400 text-amber-400"
                        : "fill-transparent text-amber-400/30"
                    }`}
                  />
                ))}
                <span className="ml-1 text-sm font-semibold tabular-nums text-[var(--g-charcoal)]">
                  {rating.toFixed(1)}
                </span>
              </div>
              <span className="text-sm font-semibold text-[var(--g-forest)] underline-offset-2 hover:underline">
                {reviewCount} customer {reviewCount === 1 ? "review" : "reviews"}
              </span>
            </a>
          ) : null}

          {product.shortDescription ? (
            <p className="mt-3 line-clamp-3 text-[15px] leading-relaxed text-[var(--g-taupe)] sm:mt-4 sm:line-clamp-none">
              {product.shortDescription}
            </p>
          ) : (
            <p className="mt-3 line-clamp-3 text-[15px] leading-relaxed text-[var(--g-taupe)] sm:mt-4 sm:line-clamp-none">
              Explore the product details, then choose the options that suit you.
            </p>
          )}

          <button
            type="button"
            onClick={scrollToDetails}
            className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--g-forest)] hover:underline"
          >
            See full specs & details
            <ChevronDown className="h-4 w-4" aria-hidden />
          </button>

          <GadgetProductWatchLinks product={product} />

          <div className="mt-5 border-y border-[var(--g-line)] py-4">
            <div className="flex flex-wrap items-end gap-3">
              <span
                className={cn(
                  "g-price-pop text-3xl font-bold tabular-nums sm:text-4xl",
                  off
                    ? "text-[var(--g-sale)]"
                    : "text-[var(--g-charcoal)] dark:text-foreground",
                )}
              >
                {formatPrice(displayPrice)}
              </span>
              {compareAtPrice && compareAtPrice > price ? (
                <span className="pb-1 text-lg text-[var(--g-taupe)] dark:text-muted-foreground line-through">
                  {formatPrice(compareAtPrice)}
                </span>
              ) : null}
              {off ? (
                <span className="g-sale-chip mb-1 px-3 py-1 text-sm">
                  SALE −{off}%
                </span>
              ) : null}
            </div>
            {product.saleEndsAt ? <SaleCountdown endsAt={product.saleEndsAt} className="mt-3" /> : null}
            {bought ? (
              <p className="mt-3 text-sm font-semibold text-emerald-700">{bought}+ people have bought this</p>
            ) : null}
            <p
              className={cn(
                "mt-3 text-sm font-semibold",
                outOfStock
                  ? "text-red-600"
                  : stock.status === "low-stock"
                    ? "text-amber-700"
                    : "text-[var(--g-charcoal)]",
              )}
            >
              {stock.label}
            </p>
            {!outOfStock && stock.status === "low-stock" ? (
              <p className="g-scarcity-chip mt-2 px-3 py-1 text-xs">
                Limited stock · Almost gone
              </p>
            ) : null}
          </div>

          <div id="gadget-buy-options">
            {axesOn ? (
              <VariantAxisPickers
                colorEnabled={product.colorEnabled}
                sizeEnabled={product.sizeEnabled}
                colorOptions={product.colorOptions}
                sizeOptions={product.sizeOptions}
                colorKey={colorKey}
                sizeKey={sizeKey}
                onColorKey={setColorKey}
                onSizeKey={setSizeKey}
              />
            ) : hasVariants ? (
              <fieldset className="mt-6">
                <legend className="mb-2 text-sm font-semibold text-[var(--g-charcoal)]">
                  Pick your option
                </legend>
                <div className="flex flex-wrap gap-2">
                  {product.variants!.map((v) => {
                    const selected = variant?._key === v._key;
                    const sold = getVariantStockState(product, v).soldOut;
                    return (
                      <button
                        key={v._key ?? v.name}
                        type="button"
                        disabled={sold}
                        aria-pressed={selected}
                        onClick={() => setLegacyVariant(v)}
                        className={cn(
                          "min-h-11 rounded-full border px-4 text-sm font-semibold transition",
                          selected
                            ? "border-[var(--g-forest)] bg-[var(--g-forest)] text-[var(--g-white)]"
                            : "border-[var(--g-line)] bg-[var(--g-white)] text-[var(--g-charcoal)] hover:border-[var(--g-forest)]",
                          sold && "cursor-not-allowed line-through opacity-40",
                        )}
                      >
                        {v.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
          </div>

          {/* ── Optional Add-ons upsell ─────────────────────────────── */}
          {(product.addons ?? []).length > 0 ? (
            <div className="mt-5 rounded-2xl border border-[var(--g-line)] bg-[var(--g-cream-deep)] p-4">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--g-sage)]">
                Optional add-ons
              </p>
              <div className="flex flex-col gap-3">
                {(product.addons ?? []).map((addon, idx) => {
                  const selected = selectedAddonKeys.has(idx);
                  return (
                    <div key={idx} className="flex items-center gap-3">
                      {addon.image ? (
                        <img
                          src={addon.image}
                          alt={addon.name}
                          className="h-12 w-12 shrink-0 rounded-lg border border-[var(--g-line)] object-contain bg-white p-1"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--g-line)] bg-white text-[var(--g-forest)]">
                          <Gift className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[var(--g-charcoal)]">
                            {addon.name}
                          </span>
                          {addon.badge ? (
                            <span className="rounded-full bg-[var(--g-forest)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--g-cream)]">
                              {addon.badge}
                            </span>
                          ) : null}
                        </div>
                        {addon.description ? (
                          <p className="mt-0.5 text-xs text-[var(--g-taupe)]">
                            {addon.description}
                          </p>
                        ) : null}
                      </div>
                      {/* Toggle pills */}
                      <div className="flex shrink-0 overflow-hidden rounded-full border border-[var(--g-line)] text-xs font-semibold">
                        <button
                          type="button"
                          aria-pressed={!selected}
                          onClick={() =>
                            setSelectedAddonKeys((prev) => {
                              const next = new Set(prev);
                              next.delete(idx);
                              return next;
                            })
                          }
                          className={cn(
                            "px-3 py-1.5 transition-colors",
                            !selected
                              ? "bg-[var(--g-charcoal)] text-[var(--g-cream)]"
                              : "bg-transparent text-[var(--g-taupe)] hover:bg-[var(--g-line)]",
                          )}
                        >
                          No thanks
                        </button>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            setSelectedAddonKeys(
                              (prev) => new Set(Array.from(prev).concat(idx)),
                            )
                          }
                          className={cn(
                            "px-3 py-1.5 transition-colors",
                            selected
                              ? "bg-[var(--g-forest)] text-[var(--g-cream)]"
                              : "bg-transparent text-[var(--g-taupe)] hover:bg-[var(--g-line)]",
                          )}
                        >
                          Add +{formatPrice(addon.price)}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            {!outOfStock ? (
              <div className="flex h-12 w-full justify-between sm:w-fit sm:justify-center items-center gap-3 rounded-full border border-[var(--g-line)] bg-[var(--g-white)] px-5 sm:px-4">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[var(--g-cream-deep)]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center font-bold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                  aria-label="Increase quantity"
                  className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[var(--g-cream-deep)]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            ) : null}
            <button
              ref={btnRef}
              type="button"
              disabled={outOfStock || !selectionReady || !priceValid}
              onClick={(e) => handleAdd(true, e)}
              className="gadget-buy-cta gadget-press inline-flex min-h-14 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] px-6 text-base font-bold tracking-wide transition-transform active:scale-95 sm:w-auto sm:flex-1 disabled:cursor-not-allowed disabled:border-[var(--g-line)] disabled:bg-[var(--g-cream-deep)] disabled:text-[var(--g-taupe)] disabled:shadow-none disabled:filter-none"
            >
              {added ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={1.75} /> Added
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
                  {!priceValid
                    ? "Unavailable"
                    : outOfStock
                      ? "Sold out"
                      : !selectionReady
                        ? "Choose options above"
                        : config.codEnabled
                          ? "Order with COD"
                          : "Add to cart"}
                </>
              )}
            </button>
          </div>

          {!outOfStock && config.codEnabled && selectionReady && priceValid ? (
            <button
              type="button"
              onClick={(e) => handleAdd(false, e)}
              className="gadget-press mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--g-charcoal)] text-sm font-bold text-[var(--g-charcoal)] transition-transform active:scale-95"
            >
              <Plus className="h-4 w-4" aria-hidden /> Add to cart
            </button>
          ) : null}

          {!outOfStock ? (
            <>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-[var(--g-charcoal)] sm:justify-start">
                <Truck className="h-4 w-4 shrink-0 text-[var(--g-forest)]" strokeWidth={1.75} aria-hidden />
                Delivered in {DELIVERY_TIME_TEXT}{eta ? ` (about ${eta})` : ""}
              </p>
              <p className="mt-1 text-center text-xs text-[var(--g-taupe)] sm:text-left">
                Opens your cart so you can review the order
              </p>
            </>
          ) : null}
          <GadgetPdpTrustRow config={config} freeShipping={Boolean(product.freeShipping)} />
          {storeOrders ? (
            <p className="text-center text-sm font-semibold">{storeOrders.toLocaleString("en-US")}+ orders placed with Buy n Try</p>
          ) : null}
        </div>
  );

  return (
    <>
      {infoColumn}

      {/* Mobile sticky CTA — safe-area for iPhone home indicator */}
      {!outOfStock && priceValid && showStickyCta ? (
        <div className="touch-manipulation gadget-sticky-cta fixed inset-x-0 bottom-0 z-30 border-t border-[var(--g-line)] bg-[var(--g-cream)] px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-3">
            {itemImage ? (
              <img
                src={itemImage}
                alt=""
                className="h-12 w-12 shrink-0 rounded-full border border-[var(--g-line)] bg-white object-cover"
              />
            ) : null}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[var(--g-charcoal)] dark:text-foreground">
                {formatPrice(displayPrice)}
              </p>
              {off ? (
                <p className="text-[11px] font-semibold text-[var(--g-forest)] dark:text-primary">
                  {off}% off
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={(e) => {
                if (!selectionReady) {
                  scrollToOptions();
                  return;
                }
                handleAdd(true, e);
              }}
              className="gadget-buy-cta gadget-press inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-[10px] text-base font-bold transition-transform active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" />
              {selectionReady
                ? config.codEnabled
                  ? "Order with COD"
                  : "Add to cart"
                : "Choose options"}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
