# SEO Data-First Implementation Plan

> For agentic workers: use superpowers:executing-plans. Steps use checkboxes.

**Goal:** More organic orders for buyntryy.com using real Search Console data.
**Architecture:** Read-only audit first, then an approved High/Medium/Low fix list, then small edits.
**Tech Stack:** Next.js 15 (apps/storefront), Supabase, Vercel, packages/shared/lib SEO helpers.
**Spec:** docs/superpowers/specs/2026-12-10-seo-data-first-design.md

## Global Constraints
- English only. No Urdu pages, no hreflang.
- No code edits before the user approves the fix list.
- No fake ratings or reviews in schema. No ranking promises.
- Label every estimate. Verify with `npm run ci` before saying done.
- No em dashes or smart quotes in code or copy.

## Review Focus
- Product pages missing Product/Offer JSON-LD or with invalid price/availability.
- Filter URLs (`?tag=`, sort, page) indexed or missing canonical.
- Out-of-stock or deleted products returning 200 or staying in sitemap.
- Titles/meta over length or duplicated across products.
- Brand-name confusion ("Buy n Try" vs "buyntryy").

---
### Task 1: Code and live audit (read-only)
Files: apps/storefront/app/layout.tsx, sitemap.ts, robots.ts, product/[slug], products/[category], bulk-order, packages/shared/lib/seo-*.ts
- [ ] Read metadata/JSON-LD generation for home, category, product, bulk-order, blog.
- [ ] Fetch 1 live URL per page type; compare with code.
- [ ] Pull GA4 and Merchant Center issues.
- [ ] Output: findings list, each file:line + severity.

### Task 2: Keyword clusters and competitors
- [ ] Group real GSC queries into clusters, one page each; estimates labelled.
- [ ] Find top 5 competitors for the clusters; list gaps.

### Task 3: Fix list for approval
- [ ] High/Medium/Low list with effort and expected impact. STOP for user OK.

### Task 4: Approved edits
- [ ] One small edit per fix. Run `npm run ci`, validate JSON-LD. Commit on branch claude/funny-brown-dt1wjz.

### Task 5: Content plan and roadmap
- [ ] 20 topics with briefs, hub/spoke links, 30/60/90 roadmap, KPIs, weekly rank list.
