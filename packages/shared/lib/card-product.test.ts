import assert from "node:assert/strict";
import test from "node:test";

import { toCardProduct, toFilterableCardProduct } from "./card-product";
import type { Product } from "./types";

const full = {
  _id: "1", name: "Watch", slug: "watch", category: "smartwatch", price: 5000, compareAtPrice: 6000,
  images: ["a.webp", "b.webp", "c.webp"], cloudinaryImages: ["x"], stockStatus: "low-stock", sku: "W1",
  badge: "New", freeShipping: true, featured: true, rating: 4.5, reviewCount: 3,
  shortDescription: "AMOLED", specifications: [{ label: "a", value: "b" }], productFaq: [], reviews: [],
} as unknown as Product;

test("a card keeps what it shows and what the cart needs", () => {
  assert.deepEqual(toCardProduct(full), {
    _id: "1", name: "Watch", slug: "watch", category: "smartwatch", price: 5000, compareAtPrice: 6000,
    images: ["a.webp"], stockStatus: "low-stock", sku: "W1", badge: "New", freeShipping: true,
    featured: true, rating: 4.5, reviewCount: 3,
  });
});

test("the picture falls back to cloudinaryImages and the text filter keeps the description", () => {
  const card = toFilterableCardProduct({ ...full, images: [] });
  assert.deepEqual(card.images, []);
  assert.deepEqual(card.cloudinaryImages, ["x"]);
  assert.equal(card.shortDescription, "AMOLED");
  assert.equal("specifications" in card, false);
});
