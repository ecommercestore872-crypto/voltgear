---
description: Daily health check for Buy N Try. Checks the code, runs tests, reads logs, summarizes what changed since yesterday. Read-only.
---

Run the daily review for this project. It is READ-ONLY.

Rules (always):
- Do not deploy, merge, push, delete, or change the live database, env vars or keys.
- On the live site use plain GET requests only. Never place an order, never send WhatsApp, never fire Meta events.
- Database and logs: read only. Never print customer names, phones, emails, addresses or any key. Show counts and error types only.
- Use Node 24: `export PATH=/opt/node24/bin:$PATH`. Run commands from the repo root.
- Final report: short, plain English, for a non-coder owner. No em dashes.

Do these 4 steps. Run independent commands in parallel.

## 1. Project health
- `git status --short` and current branch. Note uncommitted work and how far the branch is from `origin/main` (`git fetch origin main` then `git rev-list --left-right --count origin/main...HEAD`).
- `npm run lint`
- `npm run typecheck:all`
- Live site, GET only, status and time: https://buyntryy.com/ , one product page (take a slug from the home page), /cart, /about, and /xyz123 (must be 404). Use `curl -s -o /dev/null -w "%{http_code} %{time_total}s\n"`.
- Latest production deployment of the Vercel projects `voltgear` and `voltgear-admin` (Vercel MCP `list_deployments`): is it Ready, and when was it made?

## 2. Tests
- `npm run test` (about 30 seconds). Report total, passed, failed. For each failure give the test name and the first error line only.

## 3. Logs (last 24 hours)
- Vercel runtime errors for both projects (Vercel MCP `get_runtime_errors` or `get_runtime_logs` with level error). Group by route and message. Give counts.
- Supabase project `zeuhfqevqjkbzwdaxjuv` (Supabase MCP): `get_advisors` for security, then `query_logs` for api and postgres errors. Group and count. Do not print row data.
- If a tool is not available or fails, say so. Do not guess.

## 4. What changed since yesterday
- `git log origin/main --since="yesterday 00:00" --pretty="%h %an %s"` (commits on main).
- PRs merged or opened since yesterday: `gh api "repos/ecommercestore872-crypto/voltgear/pulls?state=all&sort=updated&direction=desc&per_page=30"` and keep only those updated since yesterday. Show number, title, state.
- For each merged PR, one line: what it changes for the shop in plain words.

## Report format
1. One line verdict: GREEN (all fine), YELLOW (needs a look today), RED (broken now).
2. Table: Check | Result | Note (lint, types, tests, live site, deploys, Vercel errors, Supabase errors/advisors).
3. "Changed since yesterday": 3 to 8 short bullets.
4. "Do today": at most 3 actions, most important first. Only things the evidence shows.
5. Say what you could not check.
