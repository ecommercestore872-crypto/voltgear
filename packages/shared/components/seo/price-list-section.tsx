import { StorefrontLink as Link } from "@/components/navigation/storefront-link";

type PriceListProduct = {
  _id: string;
  name: string;
  slug: string;
  price?: number;
  stockStatus?: string;
};

/** Server-rendered price table, so the prices are in the HTML search engines read. */
export function PriceListSection({
  heading,
  products,
}: {
  heading: string;
  products: PriceListProduct[];
}) {
  if (products.length === 0) return null;
  return (
    <section
      className="mx-auto max-w-4xl px-4 pt-12 sm:px-6 lg:px-8"
      aria-labelledby="price-list-heading"
    >
      <h2
        id="price-list-heading"
        className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
      >
        {heading}
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        Current Buy n Try prices in PKR, lowest first. Tap a product for specs and photos.
      </p>
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Product</th>
              <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Price</th>
              <th scope="col" className="px-4 py-3 font-semibold">Availability</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p._id} className="border-t border-slate-100">
                <td className="px-4 py-3">
                  <Link
                    href={`/product/${p.slug}`}
                    className="font-medium text-slate-900 underline-offset-2 hover:underline"
                  >
                    {p.name}
                  </Link>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-900">
                  Rs {Math.round(Number(p.price)).toLocaleString("en-PK")}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {p.stockStatus === "out-of-stock" ? "Out of stock" : "In stock"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
