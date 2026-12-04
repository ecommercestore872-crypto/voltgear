# New chat starter for VoltGear / Buy n Try SEO

## Setup (do once, before pasting the prompt)
1. Best option: open Claude Code on your own PC (desktop app or terminal) inside the `voltgear` folder, on branch `claude/busy-sagan-gfr9k2`. That session can use your logged-in Chrome.
2. Cloud chat option: Claude desktop app > Settings > Claude Code > Remote Control > share the `voltgear` folder. In the new chat Claude asks to attach to it. You approve.
3. In Chrome be logged in to: Google (Search Console, Merchant Center, Analytics), Vercel, GitHub, and the store admin.
4. Connect links expire after 2 hours. Claude can print fresh ones, or use https://platform.opus-growth.com/dashboard?view=connections
   Connected now: Search Console, Meta Ads. Not connected: Merchant Center, Google Analytics, Bing, Google Ads.
5. Paid keyword tool has 0 credits. Skip it unless you buy a pack.

## Prompt to paste
Read only these files first, in this order: docs/seo/SEO-HANDOFF.md, docs/seo/keyword-demand-2026-12.md, docs/seo/reviews-and-backlinks-plan.md, docs/seo/seo-growth-plan-2026-12.md. Also follow AGENTS.md and CLAUDE.md. Do not re-audit the repo.

Business: buyntryy.com, Pakistan electronics (earbuds, smartwatches, power banks). Goal: organic orders without ads. Ads are running right now.

Hard safety rules:
- Work only on branch claude/busy-sagan-gfr9k2. Never merge to main, deploy to production, change the live database, change admin data or spend money without my explicit written approval in this chat. Ads are running: no live risk.
- No fake ratings, reviews, prices, warranty, delivery or "official" claims. Owner terms: warranty 12 months store-wide, 7-day replacement for faulty items only, delivery 4 to 5 working days, Rs 250 delivery fee, free delivery only over Rs 5,000 or on items flagged free shipping.
- Read-only on live site and Google tools unless I approve a change.
- Replies short, plain words for a non-coder, no em dashes. End with: what changed, what I get, blocked, COMPLETE YES/NO.

Token rules: use tools (Search Console, Google Trends) before browsing. Edit only files the task needs. Run the full tests once per batch. Update docs/seo/SEO-HANDOFF.md after each milestone. Use one skill per job, not all.

Tell me which skills you will use before you start. Suggested:
- seo-aeo-geo-ultimate:seo (controller), seo-research, seo-performance, seo-technical, seo-commerce, seo-content, seo-architecture, seo-authority, seo-plan
- seo-audit:search-console-data-review, searchfit-seo:internal-linking, searchfit-seo:content-brief
- anthropic-skills:chrome-browser (my logged-in Chrome), superpowers:verification-before-completion, code-review

State of work (all on branch, nothing live): fixed home title/description and hidden H1, category titles and "How to choose" text, product titles and descriptions, 5 new guides (earbuds ANC vs ENC, airbuds, 2-in-1 watch, SIM watch, Ultra-style), guide links, Merchant feed fixes, redirects for ring-light/selfie-stick/tripod, Google Analytics G-6W76TGJTTG (prod only). Vercel preview exists but is behind login. Build, tests, lint pass.

Do these in order, stopping to ask me only where marked:
1. Search Console: pull fresh 28-day data, compare to baseline (1,248 impressions, 193 clicks, 2026-09-05 to 2026-12-03), report pages and queries gaining or losing. Read-only.
2. Using my Chrome: open Merchant Center and list errors, warnings, disapprovals for the product feed. Read-only. Report claims that may be disapproved (for example "free delivery all over Pakistan", "Official Hasbro licensed").
3. Using my Chrome: open Google Analytics property for buyntryy.com and confirm the stream URL is exactly https://buyntryy.com. Do not change settings.
4. Rewrite top 10 product short descriptions (GT5 Buds, Buds Pro 16, Firefly, K-520, Max005, Mini ZW10, Kinyo Series 9, M99, Howear HW-10, Ultra-style watch) as admin-ready text in a doc. Use only facts on each product page. ASK ME before inventing any spec.
5. Add Google Analytics purchase events on the branch (not live) so orders show in Analytics. Ask me first about the approach.
6. Internal links and more guides from docs/seo/keyword-demand-2026-12.md ("20000mah power bank price in pakistan", "wireless earbuds", "tws earbuds"). No prices unless I give them.
7. When I say "release": make a pull request for me to review. I merge it myself. After it is live, check redirects, sitemap, Merchant feed, home title, Analytics, and tell me which URLs to request indexing for in Search Console.

Stop after each numbered step with a 5-line report and wait.
