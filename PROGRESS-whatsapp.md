# WhatsApp confirm button - progress

Branch: feature/whatsapp-confirm (from main). Do not push main.

## Plan
1. DB (additive): orders.wa_manual_status + wa_manual_at (nullable); new table wa_templates.
2. Pure helpers: phone to 923XXXXXXXXX, message builder (+ tests).
3. API (admin login only): GET/PUT templates, POST order mark.
4. Page /admin/whatsapp (orders, filters, buttons) + /admin/whatsapp/templates (settings, preview).
5. Nav links, lint, typecheck, test, build.
6. Push branch, preview test, final report.

## Key decisions
- Existing order.status (new/processing/shipped...) is NOT touched: it drives stock, emails, PostEx.
  WhatsApp status is a separate column, so the live checkout and orders flow stay safe.
- Existing wa_confirmation_state columns are for the future Cloud API; left alone.

## Done
- DB migration applied (additive): orders.wa_manual_status, wa_manual_at; table wa_templates.
- Helpers + 5 tests (phone formats, multi-product, own/default template, Urdu/emoji).
- API: PUT /api/admin/whatsapp/templates, POST /api/admin/whatsapp/orders/[id] (admin login only).
- Pages: /admin/whatsapp (orders), /admin/whatsapp/templates (settings + live preview). Nav link added.
- Lint, typecheck, admin build OK. 1017 unit tests pass (npm test script fails here only because
  this Node is too old for --test-isolation; ran tsx --test directly).

## Left / Problems
- Test on Vercel preview with a real test order, then delete it.
