-- Immediate CRM event dispatch after every committed outbox insert.
--
-- A statement trigger on crm_outbox queues one pg_net HTTP request to the admin
-- dispatch route. pg_net's queue is a table, so the request only exists once the
-- inserting transaction commits; a rollback sends nothing. The route runs the
-- normal dispatcher (claim with SKIP LOCKED, retries, dead letters), so a lost,
-- repeated or concurrent kick is harmless. The one-minute cron stays the fallback.
--
-- Inert until both Vault secrets exist:
--   crm_dispatch_url    https://<admin host>/api/internal/crm/dispatch
--   crm_dispatch_secret same value as CRM_DISPATCH_SECRET on the admin app
-- Never fails the write that queued the event.

create extension if not exists pg_net with schema extensions;

create or replace function public.crm_outbox_kick()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'crm_dispatch_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'crm_dispatch_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-crm-dispatch-secret', v_secret),
    timeout_milliseconds := 15000
  );
  return null;
exception when others then
  raise warning 'crm_outbox_kick skipped: %', sqlstate;
  return null;
end $$;

revoke all on function public.crm_outbox_kick() from public, anon, authenticated;

drop trigger if exists crm_outbox_kick on public.crm_outbox;
create trigger crm_outbox_kick after insert on public.crm_outbox
  for each statement execute function public.crm_outbox_kick();
