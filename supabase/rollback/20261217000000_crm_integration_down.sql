-- Reverses 20261217000000_crm_integration.sql. Drops only what that migration added.
-- Queued events, nonces and stored command answers are lost; orders are untouched.
-- Stop the CRM worker and let its pending commands finish first: without the stored
-- answers, a retry of an already applied command would be refused as stale.
set lock_timeout = '3s';
drop trigger if exists orders_crm_deleted on public.orders;
drop function if exists public.orders_crm_deleted();
drop table if exists public.crm_order_tombstones;
drop trigger if exists orders_crm_outbox on public.orders;
drop trigger if exists orders_crm_touch on public.orders;
drop trigger if exists order_items_crm_image on public.order_items;
drop function if exists public.orders_crm_outbox();
drop function if exists public.orders_crm_touch();
drop function if exists public.order_items_crm_image();
drop function if exists public.crm_apply_decision(text, text, integer, uuid);
drop function if exists public.crm_outbox_claim(integer, integer);
drop function if exists public.crm_orders_changed(timestamptz, uuid, integer, integer);
drop function if exists public.crm_get_order(text);
drop function if exists public.crm_order_snapshot(public.orders);
drop function if exists public.crm_phone_e164(text);
drop table if exists public.crm_commands, public.crm_nonces, public.crm_outbox, public.crm_integration_settings;
drop index if exists public.orders_updated_at_id_idx;
alter table public.orders drop column if exists updated_at;
alter table public.order_items drop column if exists image_url;
