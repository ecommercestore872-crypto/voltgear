-- A second, independent kick for immediate CRM dispatch.
--
-- On staging, pg_net occasionally failed a kick with "Error in the HTTP2 framing layer"
-- (about 1 in 9), leaving the event to the one-minute cron. When the optional Vault secret
-- crm_dispatch_url_backup holds a second hostname of the same admin app, the trigger also
-- posts there. A different host means a different connection, so one broken connection no
-- longer delays the event. Extra kicks are harmless: the dispatcher claims rows with
-- SKIP LOCKED and a lease. Without the backup secret this behaves exactly as before.

create or replace function public.crm_outbox_kick()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text;
  v_backup text;
  v_secret text;
  v_headers jsonb;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'crm_dispatch_url';
  select decrypted_secret into v_backup from vault.decrypted_secrets where name = 'crm_dispatch_url_backup';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'crm_dispatch_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  v_headers := jsonb_build_object('content-type', 'application/json', 'x-crm-dispatch-secret', v_secret);
  perform net.http_post(url := v_url, body := '{}'::jsonb, headers := v_headers,
                        timeout_milliseconds := 15000);
  if v_backup is not null and v_backup <> v_url then
    perform net.http_post(url := v_backup, body := '{}'::jsonb, headers := v_headers,
                          timeout_milliseconds := 15000);
  end if;
  return null;
exception when others then
  raise warning 'crm_outbox_kick skipped: %', sqlstate;
  return null;
end $$;

revoke all on function public.crm_outbox_kick() from public, anon, authenticated;
