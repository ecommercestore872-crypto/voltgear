# Production sitemap crawl (101 URLs)
- 101/101 return HTTP 200, no redirects, no canonical mismatch.
- 3 product URLs are in the sitemap but serve a soft-404 with `noindex, nofollow` and the generic site title (status 200):
  gionee-mini-15j-tws-earbuds-bluetooth-5-4-smart-touch-control, fvip-airdopes-141-pro-tws-earbuds-35h-playtime-bluetooth-5-4, cartoon-silicone-case-for-apple-airpods-pro-2-3d-protective-cover
  The sitemap lists them (status live) but the product page loader returns nothing (probably missing data or an inactive category). Owner: open them in admin.
- No other noindex leaks; the only duplicate title is those 3 pages.
