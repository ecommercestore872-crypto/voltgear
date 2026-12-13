# QA report: Buy N Try store (public summary)

Date: 2026-12-13. Tested on a local copy of the store (throwaway database, fake keys) and, for
read-only GET checks, the live site. Nothing was written to production. Security details are NOT
in this public file; the owner has the full private report.

How to re-run: see `qa/README.md` (`npm run qa:e2e`, `npm run qa:load`).

## Result in one line
136 automated browser tests passed, 24 failed because of 2 real open issues (unknown-URL error page,
colour contrast / carousel keyboard access). The order flow passed on all 4 device profiles.

## Results

| Area | Result | Proof |
|---|---|---|
| Unit and integration tests | PASS | 1075/1075 unit tests, 5/5 stock tests |
| Type check, lint, both builds, size budget | PASS | 0 errors, 0 warnings, product page 565 KB of 720 KB |
| Browse: home, category, search, product page, no console errors, no sideways scroll | PASS | 4 device profiles |
| Cart: add, change quantity, refresh keeps it, remove | PASS | 4 device profiles |
| Checkout: valid order, totals Rs 2,000 + 250 = 2,250, saved once, thank-you page | PASS | 4 profiles |
| Checkout: empty form, wrong phones, Urdu text, double click, back button, offline then retry, slow server, out of stock, price changed | PASS | 4 profiles |
| Order saved exactly once under load | PASS | 128 simultaneous-style orders = 128 rows, stock 1000 to 872 exactly |
| Admin: login, no-login redirect, order view, status change, manual order, WhatsApp link format (92 + digits, message filled) | PASS | 4 profiles (admin on phones needs the alert popup closed first, see issues) |
| Meta pixel: ViewContent, AddToCart, InitiateCheckout, Purchase fire once; value in PKR; Purchase id = order id; 1 server record per order | PASS | test mode, SDK blocked |
| SEO: title, description, canonical, Open Graph, Product schema (price, PKR), robots, sitemap | PASS | |
| Live links: 80 sitemap URLs + 32 home links return 200 | PASS | |
| Trust pages (contact, shipping and returns "4 to 5 working days", warranty, privacy, terms, about, FAQ) | PASS | live GET |
| Unknown URL shows a 404 page | FAIL | live `/xyz123` returns HTTP 500 (see issue 1) |
| Accessibility (axe, WCAG A/AA) | FAIL (minor) | contrast on small labels, carousel not keyboard scrollable (issue 2) |
| Speed, live, mobile lab test | PARTIAL | home 94 (LCP 2.6 s), product page 90 (LCP 3.4 s); target LCP < 2.5 s not met on the product page. CLS 0 |
| Load test (local only) | PASS | 40 users, 0 failures |
| Firefox and Safari (WebKit) | NOT TESTED | browser download blocked in this environment |
| Real Instagram / Facebook in-app browsers | NOT TESTED | manual list in `qa/MANUAL-CHECKLIST-INAPP-BROWSERS.md` |
| INP (real-user responsiveness) | NOT TESTED | needs real-user data (lab TBT 150-170 ms looks fine) |
| Security | see private report | |

## Open issues (non-security)
1. Medium: opening any unknown address such as `buyntryy.com/anything` returns an error 500 instead of a 404 page.
   Cause: the page that serves CMS pages reads the database in a way the cache does not allow.
   Missing `/product/x`, `/blog/x`, `/collections/x` return 200 with a "not found" body; `/collections/x` is even indexable.
2. Low: small red labels (4.0:1 instead of 4.5:1), grey helper text on the Track page (3.9:1), and the home carousel cannot be scrolled with a keyboard.
3. Low-Medium: product page LCP 3.4 s in the lab (home 2.6 s). The hero image starts loading about 330 ms late.
4. Low: admin on phones: the "new order alerts" popup and bell cover the Create order button.
5. Low: admin order page header is squeezed on wide screens.

## Not fixed yet
No application code was changed during testing. Fixes wait for the owner's approval.
