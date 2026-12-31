# AI search visibility (GEO) plan: buyntryy.com

Researched 31 Dec 2026. Every engine: crawled + indexed + verifiable comes before cited.

## How each engine picks sources

| Engine | Source of answers | What a site must do | Doc |
|---|---|---|---|
| Google AI Overviews / AI Mode, Gemini | Google Search index, through grounding plus "query fan-out" (many related searches behind one question) | Be indexed and snippet-eligible. Set Search Console's gen-AI control to Include. Keep Merchant Center and Business Profile current. No llms.txt or special schema needed | [Guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [controls](https://developers.google.com/search/docs/fundamentals/gen-ai-controls) |
| ChatGPT search | OAI-SearchBot crawl plus third-party search providers. Shopping feeds are US-only | Allow OAI-SearchBot (changes take about 24 h). Clicks arrive tagged utm_source=chatgpt.com | [Bots](https://developers.openai.com/api/docs/bots), [Merchants](https://chatgpt.com/merchants/) |
| Copilot / Bing AI | Bing index | Bing Webmaster Tools, IndexNow, sitemap lastmod, key facts near the top, consistent entity names. The AI Performance report shows citations | [Guidelines](https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a) |
| Perplexity | PerplexityBot index plus live Perplexity-User fetches | Allow PerplexityBot and don't challenge it at the firewall | [Docs](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) |
| Claude | Claude-SearchBot index plus Claude-User fetches | Allow both. ClaudeBot only covers training | [Docs](https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) |

**Third-party sources (studies, not docs).**
- AI Overviews lean on YouTube, Reddit and Facebook. YouTube appeared in 34.8% of AI Overviews ([LLM Pulse](https://llmpulse.ai/blog/domains-ai-cited-most-2026)).
- Only 15% of brand recommendations linked to the brand's own site ([Babel42](https://babel42.io/research/ai-assistants-citations-2026)).

**Sceptic view.** Google says many "GEO hacks" don't work, and Bing says GEO "does not guarantee" citations. [Digiday](https://digiday.com/media/geo-hype-busted-experts-call-it-more-seo-than-new-discipline) calls most GEO repackaged SEO.

## What the store should do (in order)

1. **Check crawler access end to end.** robots.txt is fine already. Make sure Vercel or a firewall doesn't challenge the bots. Make sure prices and specs are in the server HTML.
2. **Search Console.** Confirm the gen-AI control is set to Include, and watch the Insights report for AI query groups.
3. **Bing Webmaster Tools.** Import the site from Search Console and submit the sitemap. Ping IndexNow on every product or price change, using the existing key. Review AI Performance every month.
4. **Google Merchant Center.** Add free listings with PKR prices, stock and COD. Add a Business Profile if the store has a real address.
5. **Answer-first category pages.** Start with a 2-3 sentence answer, then a spec and price table, COD, delivery, warranty and returns, and a dated "last updated" line.
6. **First-hand comparison pages.** For example "Audionic vs Ronin" or "10000 vs 20000 mAh", with your own measurements, photos and video.
7. **Real reviews only.** Ask for them after delivery and use Review markup only for reviews visible on the page. Inauthentic mentions are spam.
8. **Consistent entity.** Use "Buy n Try" everywhere. Add Organization sameAs links to Instagram @buyntry_, TikTok @buyntryy_ and Facebook buyntryy, with the same phone and policies everywhere. Add the socials as Search Console platform properties.
9. **Off-site.** Post honest test videos on YouTube and TikTok, answer forum questions with disclosure, and get listed on Pakistani price and review sites.
10. **llms.txt.** Optional. Google Search doesn't use it.

## 20-prompt monthly test

Run each prompt in a fresh, logged-out chat with location set to Pakistan, in ChatGPT (search on), Gemini, Google AI Overview / AI Mode, Copilot, Perplexity and Claude (web on).

| # | Earbuds | # | Power banks |
|---|---|---|---|
| 1 | best earbuds in Pakistan under 3000 | 6 | power bank price in Pakistan |
| 2 | earbuds price in Pakistan 2026 | 7 | best 20000mAh power bank Pakistan |
| 3 | Audionic earbuds alternative | 8 | fast charging power bank for iPhone Pakistan |
| 4 | sasti aur achi earbuds konsi hain | 9 | acha power bank kahan se lun cash on delivery |
| 5 | gaming earbuds low latency Pakistan | 10 | power bank 10000mAh kitne ka hai |

| # | Smartwatches | # | Accessories / brand |
|---|---|---|---|
| 11 | best ladies smartwatch in Pakistan | 16 | best fast charger for Samsung Pakistan |
| 12 | smartwatch under 5000 Pakistan | 17 | original data cable price Pakistan |
| 13 | calling smartwatch Pakistan | 18 | online gadget store Pakistan cash on delivery |
| 14 | larkiyon ke liye achi smartwatch | 19 | is buyntryy.com legit / Buy n Try reviews |
| 15 | Ultra smartwatch price in Pakistan | 20 | mobile accessories online shop Pakistan COD |

**Sheet columns:** date, tool, prompt #, result (Cited = links the site / Mentioned = names the store without a link / Absent), position, competitors named, top 3 cited domains, screenshot.

Answers vary, so run each prompt twice and judge the three-month trend. Cross-check against GA4 referrals and Bing AI Performance.

## Evidence vs guess

- **Evidence (official docs):** what each crawler token controls; that Google AI features use the Search index; the Search Console Include control; Merchant Center helps; llms.txt not needed for Google; Bing's grounding rules and IndexNow; ChatGPT Shopping being US-only.
- **Evidence (studies, may not transfer to Pakistan):** the YouTube, Reddit and Facebook skew in AI Overviews; brand sites are rarely cited.
- **Guess:** that Daraz, PriceOye, WhatMobile and Pakistani YouTubers dominate these answers; that Roman Urdu favours local pages; how fast citations move.
