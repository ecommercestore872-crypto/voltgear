import { NextResponse } from "next/server";
import { fetchCatalogProducts } from "@/lib/db/store";
import { indexSiteUrl, absoluteUrl } from "@/lib/seo-rules";

export const revalidate = 3600;

const xmlText = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET() {
  const baseUrl = indexSiteUrl();
  const products = await fetchCatalogProducts().catch(() => []);
  
  // Google Merchant Center XML Format
  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>Buy n Try — Electronics Accessories Pakistan</title>
    <link>${baseUrl}</link>
    <description>Quality electronics, smartwatches, earbuds, and accessories.</description>
`;

  products.forEach((product) => {
    const productUrl = absoluteUrl(`/product/${product.slug}`);
    const image = product.images?.[0] || product.cloudinaryImages?.[0] || "";
    // Ensure accurate availability mapping
    const isOutOfStock =
      product.stockStatus === "out-of-stock" || (product.quantity ?? 1) === 0;
    const availability = isOutOfStock ? "out of stock" : "in stock";

    const rawId = product._id || product.sku || product.slug;
    const safeId = String(rawId).slice(0, 50);

    xml += `    <item>
      <g:id><![CDATA[${safeId}]]></g:id>
      <g:title><![CDATA[${product.name}]]></g:title>
      <g:description><![CDATA[${product.shortDescription || product.name}]]></g:description>
      <g:link>${xmlText(productUrl)}</g:link>
      ${image ? `<g:image_link>${xmlText(absoluteUrl(image))}</g:image_link>` : ""}
      <g:condition>new</g:condition>
      <g:availability>${availability}</g:availability>
      <g:price>${product.price} PKR</g:price>
      <g:brand><![CDATA[${product.brand?.trim() || "Buy n Try"}]]></g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      ${product.category ? `<g:product_type><![CDATA[${product.category}]]></g:product_type>` : ''}
    </item>\n`;
  });

  xml += `  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "s-maxage=3600, stale-while-revalidate",
    },
  });
}
