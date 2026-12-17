-- Reverses 20261218000000_crm_snapshot_v2.sql: restores the phase 4 definitions.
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
           and new.wa_manual_status in ('confirmed', 'cancelled'))) then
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
    'customer', jsonb_build_object(
      'name', coalesce(p_order.customer->>'name', ''),
      'phone_e164', public.crm_phone_e164(p_order.customer->>'phone'),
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
        'quantity', oi.quantity,
        'unit_price', coalesce(oi.price, 0),
        'image', case when oi.image_url is not null then jsonb_build_object('url', oi.image_url) end
      ) order by oi.id)
      from public.order_items oi where oi.order_id = p_order.id), '[]'::jsonb)
  );
$$;

reset lock_timeout;
