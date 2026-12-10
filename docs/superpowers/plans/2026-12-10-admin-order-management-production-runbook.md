# Production runbook: admin order management

Nothing here has been run on production. Do not run it until you approve each step.

## What the migration does
File: `supabase/migrations/20261210000000_admin_order_management.sql`
- `orders`: adds `source` (default `website`) and `version` (default `1`). Existing orders keep all data; they become source `website`, version 1.
- Adds a trigger that raises `version` when an order's status, customer, amounts or PostEx booking change.
- Adds table `order_audit_log` (edit history). Server only.
- Adds two functions: `admin_update_order` and `admin_create_order`. Server only (service role).
- It does not change checkout functions, products, stock or any existing row.
- It is safe to run twice (it uses IF NOT EXISTS, CREATE OR REPLACE, DROP TRIGGER IF EXISTS).

## Steps
1. Pick a quiet time (few orders coming in). The check constraint scans `orders` once, which is quick.
2. Backup. In the Supabase dashboard open Database, Backups, and confirm a backup from the last 24 hours exists. If you want an extra copy, run on your computer (use the connection string from Settings, Database; never paste it into chat):
   ```bash
   pg_dump "$SUPABASE_DB_URL" --schema=public --table=public.orders --table=public.order_items --table=public.products -f before-order-management.sql
   ```
3. Apply the migration. Supabase dashboard, SQL Editor, new query, paste the whole migration file, Run. (Or `supabase db push` if the project is linked.) If you use the SQL Editor, a later `supabase db push` will try to apply it again; that is safe.
4. Check it worked (read-only queries, run one by one):
   ```sql
   select column_name from information_schema.columns where table_schema='public' and table_name='orders' and column_name in ('source','version');
   select source, count(*) from public.orders group by 1;
   select proname from pg_proc where proname in ('admin_update_order','admin_create_order');
   select has_function_privilege('anon','public.admin_update_order(text,integer,jsonb,text)','execute') as anon_can_run;
   ```
   Expected: two column rows; one source row `website`; two function names; `anon_can_run` = false.
5. Deploy the admin app on Vercel (admin project only). The storefront needs no deploy.
6. Test in the admin on your phone:
   - New order (source: Other), one product that tracks stock, one unit. Check the product's stock dropped by 1.
   - Open the order, change quantity to 2, Save. Stock drops by 1 more. Open Change history and see the rows.
   - Cancel the order from Update status. Stock goes back. Archive it.
7. Place one normal website order and check it appears with source Website and that stock still drops.

## Rollback
Do level 1 first. Most problems need only level 1.

Level 1: code only (no data loss). In Vercel, open the admin project, Deployments, choose the previous deployment, Promote to Production. The old admin code ignores the new columns and functions. Leave the migration in place.

Level 2: remove the database changes (only if you must). First do level 1, because the new admin code reads the `source` column. Export the history first if you want to keep it (Table Editor, `order_audit_log`, Export). Then run:
```sql
begin;
drop trigger if exists orders_bump_version on public.orders;
drop function if exists public.orders_bump_version();
drop function if exists public.admin_update_order(text, integer, jsonb, text);
drop function if exists public.admin_create_order(text, text, jsonb, numeric, numeric, jsonb, text, text, text);
drop table if exists public.order_audit_log;
alter table public.orders drop constraint if exists orders_source_check;
alter table public.orders drop column if exists source;
alter table public.orders drop column if exists version;
commit;
```
What you lose: the edit history, and the source label of manual orders. What stays: every order, item and stock number, including stock changes already made by edits or manual orders (those are real).
