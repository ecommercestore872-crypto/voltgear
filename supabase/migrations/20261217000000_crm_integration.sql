-- AI CRM integration (contract v1). Additive only, and inert until
-- crm_integration_settings.enabled is set to true.
-- Needs 20261210000000_admin_order_management.sql (orders.version, order_audit_log).
-- Reverse with supabase/rollback/20261217000000_crm_integration_down.sql

-- The ALTERs below need a short exclusive lock. Fail and retry later rather than
-- queue checkout behind a slow query.
set lock_timeout = '3s';

-- A trigger below reads this column. Stop here if 20261201000000 was never applied,
-- instead of installing a trigger that fails every order update.
select wa_manual_status from public.orders limit 0;

alter table public.orders
  add column if not exists updated_at timestamptz not null default now();
create index if not exists orders_updated_at_id_idx on public.orders (updated_at, id);

alter table public.order_items add column if not exists image_url text;

create table if not exists public.crm_integration_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false
);
insert into public.crm_integration_settings (id) values (1) on conflict do nothing;

-- Transactional outbox. A row says "this order changed"; the payload is built
-- from the committed order at send time, so no customer data is copied here.
create table if not exists public.crm_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id text not null,
  event_type text not null check (event_type in ('order.created', 'order.updated', 'order.deleted')),
  origin text not null check (origin in ('crm', 'admin', 'customer', 'courier', 'system')),
  status text not null default 'pending' check (status in ('pending', 'delivered', 'dead')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now()
);
create index if not exists crm_outbox_due_idx on public.crm_outbox (next_attempt_at) where status = 'pending';

-- Deleted orders, so reconciliation can report them. Order id only.
create table if not exists public.crm_order_tombstones (
  order_id text primary key,
  deleted_at timestamptz not null default clock_timestamp()
);
create index if not exists crm_order_tombstones_deleted_at_idx on public.crm_order_tombstones (deleted_at);

create table if not exists public.crm_nonces (
  nonce text primary key,
  expires_at timestamptz not null
);
create index if not exists crm_nonces_expiry_idx on public.crm_nonces (expires_at);

create table if not exists public.crm_commands (
  idempotency_key uuid primary key,
  fingerprint text not null,
  http_status integer not null,
  response jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.crm_integration_settings enable row level security;
alter table public.crm_outbox enable row level security;
alter table public.crm_nonces enable row level security;
alter table public.crm_commands enable row level security;
alter table public.crm_order_tombstones enable row level security;
revoke all on public.crm_integration_settings, public.crm_outbox, public.crm_nonces, public.crm_commands,
  public.crm_order_tombstones
  from public, anon, authenticated;
grant select on public.crm_integration_settings to service_role;
-- Insert and update for the delete trigger, which runs as the deleting role.
grant select, insert, update on public.crm_order_tombstones to service_role;
grant select, insert, update, delete on public.crm_outbox, public.crm_nonces to service_role;
grant select, insert on public.crm_commands to service_role;

-- Modification time, plus a version bump when only the confirmation state moved
-- (orders_bump_version already covers status, customer, totals and booking).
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

drop trigger if exists orders_crm_touch on public.orders;
create trigger orders_crm_touch before update on public.orders
  for each row execute function public.orders_crm_touch();

-- Snapshot of the product picture at the time the line was written. Never blocks checkout.
create or replace function public.order_items_crm_image()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.image_url is null and new.slug is not null then
    begin
      select coalesce(
        (select pv.image_url from public.product_variants pv
          where pv.product_id = p.id and pv.key = new.variant_key and pv.image_url like 'https://%' limit 1),
        (select pi.url from public.product_images pi
          where pi.product_id = p.id and pi.url like 'https://%' order by pi.sort_order, pi.id limit 1),
        case when jsonb_typeof(p.cloudinary_images) = 'array' and p.cloudinary_images->>0 like 'https://%'
          then p.cloudinary_images->>0 end
      ) into new.image_url
      from public.products p where p.slug = new.slug;
    exception when others then
      new.image_url := null;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists order_items_crm_image on public.order_items;
create trigger order_items_crm_image before insert on public.order_items
  for each row execute function public.order_items_crm_image();

-- Queue an event in the same transaction as the order change. A failure here
-- must never fail a customer's order: reconciliation picks up what is missed.
create or replace function public.orders_crm_outbox()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if coalesce(new.is_demo, false) then return null; end if;
  if tg_op = 'UPDATE' and new.version = old.version then return null; end if;
  begin
    if (select enabled from public.crm_integration_settings where id = 1) then
      insert into public.crm_outbox (order_id, event_type, origin) values (
        new.order_id,
        case when tg_op = 'INSERT' then 'order.created' else 'order.updated' end,
        coalesce(
          nullif(current_setting('crm.origin', true), ''),
          case when tg_op = 'INSERT' and new.source = 'website' then 'customer'
               when tg_op = 'INSERT' then 'admin'
               -- Only the admin, PostEx sync and the CRM (labelled above) change versioned fields.
               when exists (select 1 from jsonb_each(to_jsonb(new)) n
                            where n.key like 'postex\_%' and n.value is distinct from to_jsonb(old) -> n.key)
                 then 'courier'
               else 'admin' end)
      );
    end if;
  exception when others then
    raise warning 'crm outbox insert failed: %', sqlstate;
  end;
  return null;
end;
$$;

drop trigger if exists orders_crm_outbox on public.orders;
create trigger orders_crm_outbox after insert or update on public.orders
  for each row execute function public.orders_crm_outbox();

-- A deleted order leaves a tombstone and an event. Never blocks the delete.
-- The tombstone is written even while the integration is off, so reconciliation
-- reports the deletion after it is switched back on.
create or replace function public.orders_crm_deleted()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if coalesce(old.is_demo, false) then return null; end if;
  begin
    insert into public.crm_order_tombstones (order_id) values (old.order_id)
      on conflict (order_id) do update set deleted_at = clock_timestamp();
    if (select enabled from public.crm_integration_settings where id = 1) then
      insert into public.crm_outbox (order_id, event_type, origin)
        values (old.order_id, 'order.deleted', coalesce(nullif(current_setting('crm.origin', true), ''), 'admin'));
    end if;
  exception when others then
    raise warning 'crm tombstone insert failed: %', sqlstate;
  end;
  return null;
end;
$$;

drop trigger if exists orders_crm_deleted on public.orders;
create trigger orders_crm_deleted after delete on public.orders
  for each row execute function public.orders_crm_deleted();

create or replace function public.crm_phone_e164(p_raw text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case
    when d ~ '^(0092|92|0)?3[0-9]{9}$' then '+92' || right(d, 10)
  end
  from (select regexp_replace(coalesce(p_raw, ''), '[^0-9]', '', 'g') as d) x;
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

create or replace function public.crm_get_order(p_order_id text)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select public.crm_order_snapshot(o) from public.orders o
  where o.order_id = p_order_id and not coalesce(o.is_demo, false);
$$;

-- Reconciliation feed. Rows newer than the lag are held back, because a
-- transaction that started earlier may still commit with an older updated_at.
create or replace function public.crm_orders_changed(
  p_after timestamptz, p_after_id uuid, p_limit integer, p_lag_seconds integer
) returns jsonb language sql stable set search_path = public, pg_temp as $$
  with page as (
    select o as row, o.updated_at, o.id from public.orders o
    where not coalesce(o.is_demo, false)
      and o.updated_at <= now() - make_interval(secs => p_lag_seconds)
      and (p_after is null or (o.updated_at, o.id) > (p_after, p_after_id))
    order by o.updated_at, o.id
    limit p_limit + 1
  ), kept as (
    select * from page order by updated_at, id limit p_limit
  ), upto as (
    -- Deletions in the same time window as this page. Repeats are harmless: deleting twice is a no-op.
    select case when (select count(*) from page) > p_limit then (select max(updated_at) from kept)
                else now() - make_interval(secs => p_lag_seconds) end as at
  )
  select jsonb_build_object(
    'orders', coalesce((select jsonb_agg(public.crm_order_snapshot(row) order by updated_at, id) from kept), '[]'::jsonb),
    -- Bounded by the cursor window, which always advances (see 'last').
    'deleted', coalesce((select jsonb_agg(t.order_id order by t.deleted_at) from public.crm_order_tombstones t
                         where (p_after is null or t.deleted_at >= p_after) and t.deleted_at <= (select at from upto)),
                        '[]'::jsonb),
    'has_more', (select count(*) from page) > p_limit,
    -- A complete page covers everything up to the lag boundary, so the cursor moves there even
    -- when no order changed. Otherwise the same deletions would be resent on every poll.
    'last', case when (select count(*) from page) > p_limit then
              (select jsonb_build_object('at', to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'id', id)
               from kept order by updated_at desc, id desc limit 1)
            else jsonb_build_object('at', to_char((select at from upto) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
                                    'id', 'ffffffff-ffff-ffff-ffff-ffffffffffff')
            end
  );
$$;

-- Claim due events with a lease, so two cron runs do not send the same batch.
create or replace function public.crm_outbox_claim(p_limit integer, p_lease_seconds integer)
returns setof public.crm_outbox language sql set search_path = public, pg_temp as $$
  update public.crm_outbox b
  set next_attempt_at = now() + make_interval(secs => p_lease_seconds)
  where b.id in (
    select id from public.crm_outbox
    where status = 'pending' and next_attempt_at <= now()
    order by next_attempt_at
    limit p_limit
    for update skip locked)
  returning b.*;
$$;

-- Confirm or cancel on behalf of the CRM. One transaction: idempotency record,
-- version check, order change, stock, audit row. A repeated key gets the stored answer.
create or replace function public.crm_apply_decision(
  p_order_id text, p_decision text, p_expected_version integer, p_key uuid
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_fingerprint text := p_order_id || '|' || p_decision || '|' || p_expected_version;
  v_seen public.crm_commands%rowtype;
  v_order public.orders%rowtype;
  v_status integer := 200;
  v_body jsonb;
  v_version integer;
begin
  if p_decision is null or p_decision not in ('confirmed', 'cancelled') then
    return jsonb_build_object('http_status', 422, 'body', jsonb_build_object('error', 'invalid_decision'));
  end if;

  -- Serialises concurrent requests that carry the same key.
  perform pg_advisory_xact_lock(hashtextextended('crm_command:' || p_key::text, 0));
  select * into v_seen from public.crm_commands where idempotency_key = p_key;
  if found then
    if v_seen.fingerprint <> v_fingerprint then
      return jsonb_build_object('http_status', 422, 'body', jsonb_build_object('error', 'idempotency_key_reused'));
    end if;
    return jsonb_build_object('http_status', v_seen.http_status, 'body', v_seen.response);
  end if;

  -- The kill switch stops commands too. Not stored, so a retry works once it is on again.
  if not coalesce((select enabled from public.crm_integration_settings where id = 1), false) then
    return jsonb_build_object('http_status', 503, 'body', jsonb_build_object('error', 'integration_disabled'));
  end if;

  select * into v_order from public.orders where order_id = p_order_id for update;
  if not found or coalesce(v_order.is_demo, false) then
    v_status := 404;
    v_body := jsonb_build_object('error', 'order_not_found');
  elsif v_order.version <> p_expected_version then
    v_status := 409;
    v_body := jsonb_build_object('error', 'stale_version', 'version', v_order.version);
  elsif v_order.status not in ('new', 'processing')
     or v_order.postex_tracking_number is not null
     or coalesce(v_order.postex_booking_state, 'not_requested') not in ('not_requested', 'rejected') then
    v_status := 409;
    v_body := jsonb_build_object('error', 'order_locked', 'version', v_order.version);
  else
    perform set_config('crm.origin', 'crm', true);
    if p_decision = 'cancelled' then
      perform public.cancel_order_restore_inventory(p_order_id, 'Cancelled by customer (AI CRM)');
    end if;
    update public.orders
    set wa_confirmation_state = case when p_decision = 'confirmed' then 'confirmed' else 'declined' end,
        wa_updated_at = now(),
        -- The admin WhatsApp queue reads this column.
        wa_manual_status = p_decision,
        wa_manual_at = now()
    where id = v_order.id
    returning version into v_version;
    insert into public.order_audit_log (change_id, order_id, field, old_value, new_value, actor)
    values (p_key, v_order.id, 'crm.decision',
            jsonb_build_object('status', v_order.status, 'confirmation', v_order.wa_confirmation_state),
            to_jsonb(p_decision), 'crm');
    perform set_config('crm.origin', '', true);
    select version into v_version from public.orders where id = v_order.id;
    v_body := jsonb_build_object('ok', true, 'version', v_version);
  end if;

  insert into public.crm_commands (idempotency_key, fingerprint, http_status, response)
  values (p_key, v_fingerprint, v_status, v_body);
  return jsonb_build_object('http_status', v_status, 'body', v_body);
end;
$$;

revoke all on function
  public.orders_crm_touch(), public.order_items_crm_image(), public.orders_crm_outbox(), public.orders_crm_deleted(),
  public.crm_phone_e164(text), public.crm_order_snapshot(public.orders), public.crm_get_order(text),
  public.crm_orders_changed(timestamptz, uuid, integer, integer),
  public.crm_outbox_claim(integer, integer), public.crm_apply_decision(text, text, integer, uuid)
  from public, anon, authenticated;
grant execute on function
  public.crm_phone_e164(text), public.crm_order_snapshot(public.orders), public.crm_get_order(text),
  public.crm_orders_changed(timestamptz, uuid, integer, integer),
  public.crm_outbox_claim(integer, integer), public.crm_apply_decision(text, text, integer, uuid)
  to service_role;

reset lock_timeout;
