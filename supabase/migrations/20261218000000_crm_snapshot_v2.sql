-- CRM phase 5: richer order snapshot (dates, money breakdown, contact, shipment) and a
-- version bump when the courier status changes, so delivery outcomes reach the CRM.
-- Additive: the CRM ignores fields it does not know. Text is cut to the CRM contract limits,
-- so one long address can never make the CRM refuse a whole order.
-- Rollback: supabase/rollback/20261218000000_crm_snapshot_v2_down.sql
set lock_timeout = '3s';

create or replace function public.orders_crm_touch()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  -- Not now(): that is the transaction's start time and can fall behind the reconciliation cursor.
  new.updated_at := clock_timestamp();
  -- A confirmation recorded by hand in admin must also make a queued CRM decision stale.
  if new.version = old.version and (
       new.wa_confirmation_state is distinct from old.wa_confirmation_state
       or (new.wa_manual_status is distinct from old.wa_manual_status
           and new.wa_manual_status in ('confirmed', 'cancelled'))
       -- Courier progress (delivered, failed, returned) must reach the CRM too.
       or new.postex_latest_normalized_status is distinct from old.postex_latest_normalized_status) then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

create or replace function public.crm_order_snapshot(p_order public.orders)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'order_id', p_order.order_id,
    'version', p_order.version,
    'status', p_order.status,
    'confirmation', p_order.wa_confirmation_state,
    'currency', 'PKR',
    'total', p_order.total,
    'updated_at', p_order.updated_at,
    'created_at', p_order.created_at,
    'payment', left(p_order.payment, 40),
    'subtotal', p_order.subtotal,
    'shipping', p_order.shipping,
    'discount', coalesce(p_order.discount, 0),
    'shipment', case when p_order.postex_tracking_number is not null
        or coalesce(p_order.postex_booking_state, 'not_requested') <> 'not_requested'
      then jsonb_build_object(
        'courier', 'PostEx',
        'tracking_number', left(p_order.postex_tracking_number, 80),
        'booking_state', left(p_order.postex_booking_state, 40),
        'status', left(p_order.postex_latest_normalized_status, 60),
        'updated_at', p_order.postex_latest_event_at)
      end,
    'customer', jsonb_build_object(
      'name', coalesce(p_order.customer->>'name', ''),
      'phone_e164', public.crm_phone_e164(p_order.customer->>'phone'),
      'email', left(nullif(btrim(p_order.customer->>'email'), ''), 254),
      'city', left(nullif(btrim(p_order.customer->>'city'), ''), 120),
      'address', left(nullif(btrim(p_order.customer->>'address'), ''), 1000),
      'whatsapp_consent', case
        when jsonb_typeof(p_order.customer->'whatsappConsent') = 'object' then jsonb_build_object(
          -- Only for the number that ticked the box; an admin phone correction voids it.
          'granted', coalesce(
            p_order.customer->'whatsappConsent'->'granted' = 'true'::jsonb
            and p_order.customer->'whatsappConsent'->>'phone' = p_order.customer->>'phone', false),
          -- Consent is given by placing the order, so the order time is the consent time.
          'at', to_char(p_order.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        end
    ),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', coalesce(oi.name, oi.slug, ''),
        'slug', oi.slug,
        'variant', oi.variant_name,
        'variant_sku', left(oi.variant_sku, 120),
        'quantity', oi.quantity,
        'unit_price', coalesce(oi.price, 0),
        'image', case when oi.image_url is not null then jsonb_build_object('url', oi.image_url) end
      ) order by oi.id)
      from public.order_items oi where oi.order_id = p_order.id), '[]'::jsonb)
  );
$$;

reset lock_timeout;
