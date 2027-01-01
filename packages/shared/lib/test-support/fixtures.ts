/** Synthetic rows shaped like the PostgREST answers the stores read. No real customer data. */

export function orderRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "9f8d9a9a-a67d-499f-a77e-12d225ab2c05",
    order_id: "BNT-1001",
    customer: {
      name: "Test Buyer",
      email: "buyer@example.test",
      phone: "+923001234567",
      address: "House 1, Street 2, Block 3",
      city: "Lahore",
      province: "PB",
    },
    payment: "cod",
    subtotal: 2000,
    shipping: 250,
    discount: 0,
    promo_code: null,
    total: 2250,
    status: "new",
    status_updated_at: null,
    created_at: new Date().toISOString(),
    is_demo: false,
    archived_at: null,
    postex_tracking_number: null,
    version: 1,
    order_items: [
      { id: "item-1", name: "Test Earbuds", slug: "test-earbuds", price: 2000, quantity: 1, line_total: 2000, variant_key: null, variant_sku: null, variant_name: null },
    ],
    order_status_history: [{ id: "h1", status: "new", note: "Order placed", at: new Date().toISOString() }],
    ...overrides,
  };
}

export function productRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "d95e3db1-41fd-4313-8b05-4f309f471e03",
    name: "Test Earbuds",
    slug: "test-earbuds",
    sku: "TEST-EB-1",
    category: "earbuds",
    price: 2000,
    compare_at_price: null,
    short_description: "Test earbuds",
    stock_status: "in-stock",
    featured: true,
    status: "published",
    is_demo: false,
    quantity: 50,
    color_enabled: false,
    size_enabled: false,
    color_options: [],
    size_options: [],
    free_shipping: false,
    addons: [],
    sale_price: null,
    sale_ends_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    cloudinary_images: [],
    product_images: [],
    product_variants: [],
    product_reviews: [],
    review_submissions: [],
    ...overrides,
  };
}
