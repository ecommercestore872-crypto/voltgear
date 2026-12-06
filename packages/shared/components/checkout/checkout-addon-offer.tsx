"use client";

import { useEffect, useState } from "react";

import { useCart } from "@/components/cart/cart-provider";
import { CHECKOUT_ADDON_SLUG } from "@/lib/checkout-addon";
import { fetchStoreProductBySlug } from "@/lib/store-client";
import { imageUrl } from "@/lib/sanity/image";
import { getStockState } from "@/lib/stock";
import { isPurchasablePrice } from "@/lib/product-price-rules";
import type { Product } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

/** One small add-on card for the checkout order summary. Never pre-selected. */
export function CheckoutAddonOffer({ className }: { className?: string }) {
  const { items, addItem, removeItem } = useCart();
  const [product, setProduct] = useState<Product | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchStoreProductBySlug(CHECKOUT_ADDON_SLUG)
      .then((p) => { if (!cancelled) setProduct(p); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (
    !product ||
    product.variants?.length ||
    product.stockStatus === "out-of-stock" ||
    !getStockState(product.stockStatus).purchasable ||
    !isPurchasablePrice(product.price)
  ) {
    return null;
  }

  const inCart = items.some((i) => i.slug === product.slug);
  const img = product.images?.[0];

  function toggle() {
    if (!product) return;
    if (inCart) {
      removeItem(product.slug);
      return;
    }
    addItem({
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: img ? imageUrl(img, { w: 128 }) : undefined,
      productId: product._id,
      freeShipping: Boolean(product.freeShipping),
      ...(product.sku ? { sku: product.sku } : {}),
    });
  }

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-lg border border-dashed border-[var(--g-line)] bg-[var(--g-cream-deep)]/40 p-2",
        className,
      )}
    >
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl(img, { w: 96 })}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          className="h-10 w-10 shrink-0 rounded-md border border-[var(--g-line)] bg-muted object-cover"
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-1 text-xs font-semibold text-foreground">{product.name}</p>
        <p className="text-xs tabular-nums text-muted-foreground">
          <span className="font-bold text-foreground">{formatPrice(product.price)}</span>
          {product.compareAtPrice && product.compareAtPrice > product.price ? (
            <span className="ml-1.5 line-through">{formatPrice(product.compareAtPrice)}</span>
          ) : null}
        </p>
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={inCart}
        className={cn(
          "min-h-11 shrink-0 rounded-md border px-3 text-xs font-bold",
          inCart
            ? "border-[var(--g-line)] bg-card text-muted-foreground"
            : "border-primary bg-primary/10 text-primary",
        )}
      >
        {inCart ? "Remove" : "Add to order"}
      </button>
    </div>
  );
}
