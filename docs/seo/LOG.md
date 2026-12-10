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
