# QA tests (local only)

These tests run against a throwaway local copy of the store (local Postgres + PostgREST + the two
Next.js apps built with fake keys). They never touch the live site or the live database.

Run everything (stack must be up, see below):

```bash
npm run qa:e2e          # Chromium: desktop, small Android, iPhone-size, tablet
QA_ALL_BROWSERS=1 npm run qa:e2e   # also Firefox and WebKit (needs their browsers installed)
npm run qa:load         # k6 load test, refuses any non-local URL
```

What is covered: browse, cart, checkout (valid, empty, wrong phone, Urdu, double click, back,
offline, slow, out of stock, price changed), order saved once, Meta pixel events fire once,
admin login, order view and status change, manual order, WhatsApp link format, accessibility
(axe), SEO basics, load.

Needs: `psql`, a local Postgres with all migrations in `supabase/migrations` plus `qa/seed-test.sql`,
PostgREST, `qa/local-rest-proxy.mjs` (adds the `/rest/v1` prefix), both apps built and started with
the local env (`QA_ENV_FILE` points to it, default `/var/lib/qa-pg/app.env`), and
`NEXT_PUBLIC_META_TEST_MODE=true`. `QA_BASE_URL` (default http://127.0.0.1:3000) and
`QA_ADMIN_URL` (default http://127.0.0.1:3001) choose the apps.

Known gap: the one-time stack setup (initdb, roles, migrations, JWT keys, builds) was done by hand
and is not scripted yet.
