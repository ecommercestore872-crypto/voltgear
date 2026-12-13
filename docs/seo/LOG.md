# SEO LOG (unattended run, 2026-12-10)
## Plan
1 Baseline: GSC/GA4/Merchant data -> docs/seo/data, BASELINE.md
2 Competitors + keyword map -> KEYWORD_MAP.csv
3 Code fixes (small commits): bulk-order metadata, product meta, sitemap, /products schema, brand alt names, content pages
4 Verify (typecheck/tests/build if deps install), write ROADMAP.md
## Decisions
- Branch: system rules allow pushing only to claude/funny-brown-dt1wjz, so I use it instead of seo/overnight-YYYYMMDD.
- Never push to main and never promote to production (not possible/allowed from here). Preview deploy only if safely possible; else logged.
- Skills: only loaded when they add value; many overlap, so I use the specific ones.
- Tests (`npm test`) cannot run: needs Node 24, container has Node 22. Typecheck passes (tsc). Build not run (needs env/secrets); verified by typecheck only.
- Brand aliases already in Organization schema (seo-rules.ts:133-141): fix 6 schema part not needed.
- Blog/guide content lives in Supabase. Rule says no DB changes, so new guides are written as briefs in docs/seo/CONTENT_BRIEFS.md and not published.
- Merchant Center issues need dashboard/admin action: logged for owner.
- Production promotion skipped: only the claude/funny-brown-dt1wjz branch may be pushed; no push to main.
- Keyword volumes/difficulty: Keyword Planner not pulled (budget); map uses real GSC evidence and tiers labelled "(est.)".
- Competitors found via live web search, not seo_create competitor tool.
- /product2 redirect works (308). http->https works.
- Rank tracking setup (seo_create) not done: owner can add the 15 clusters.
## Follow-up run (2026-12-10)
- Node 24.24 (downloaded tarball). npm test: 1075 pass, 0 fail. Lint: clean. Typecheck: clean. Build (storefront): passes.
- Preview: Vercel git integration built branch claude/funny-brown-dt1wjz commit 648f071. Docs-only commits are skipped by the repo's ignore script, so a small code commit (bulk-order H1) was needed. Preview URL: https://voltgear-git-claude-funny-bro-18d6eb-hassaans-projects-e3451522.vercel.app (login required). Not promoted.
- Preview host blocked from sandbox shell, so I read it through the Vercel connector's fetch tool.
- Keyword Planner blocked (no Google Ads link in Supermetrics; Opus SEO credits 0). Rank tracking blocked (credits). Saved GSC-based rank baseline instead.
- aggregateRating left as is (comes from approved reviews only); owner to confirm authenticity.
- Merchant feed brand fallback "Buy n Try" left (real brand must be set in product data; I will not guess brands).
- 3 sitemap URLs serve noindex soft-404: needs owner check; I did not change sitemap logic without DB access.

## 2026-12-13 Merge and tests
- Unpublished 5 products (3 with price 0, 2 lookalike listings). Published 4 guides (earbuds under 2000/3000/5000, smartwatch under 5000). Held back smartwatch under 3000.
- Deep test (Playwright, mobile and desktop, local): product pages, cart add/qty/subtotal, checkout validation, mocked order payload (COD, total correct), 15 other pages. No failures caused by our changes.
- Known old issues (not from this PR): unknown single-word URLs return 500 instead of 404 on production (/[slug] page); home page has no H1; /api/deals/quote returns 500 locally (no DB).
- PR 70 merged (decfb74). Production checked: bulk-order title, /products schema, sitemap bulk-order OK.
- Manual left: submit sitemap in Search Console; Merchant Center price 0 items and brand fields; Keyword Planner needs Google Ads link.
