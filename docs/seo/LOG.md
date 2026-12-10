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
