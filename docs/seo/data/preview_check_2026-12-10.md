# Preview check (commit 648f071, Vercel preview, read through the Vercel connector)
- /bulk-order: title, description, canonical OK, index,follow; H1 "Bulk & wholesale orders in Pakistan"; JSON-LD WebSite + Organization parse OK.
- /products: CollectionPage + ItemList (20 items) + BreadcrumbList parse OK.
- 3 product pages (GT5 Buds, Max005, Kinyo S9): Product + Offer + BreadcrumbList parse OK. Prices 6499 / 3999 / 3000 PKR = Merchant Center. InStock = Merchant Center. New snippet starts with price + COD.
- aggregateRating present on GT5 (2 reviews) and Kinyo (1 review): from the site's approved-review table. Authenticity NOT verifiable from here; owner must confirm.
- Brand missing in Product schema for GT5 and Kinyo (listing has no manufacturer brand): fill brand in admin.
- Lighthouse "after" NOT measured: preview host is blocked from the test sandbox and behind login. Changes are metadata and one small inline JSON-LD script only.
