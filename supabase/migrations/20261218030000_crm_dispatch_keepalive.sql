-- Keep pg_net's connections to the dispatch hosts warm.
--
-- On staging, a kick sent after the connection had been idle for roughly 75-120 seconds failed
-- with "Error in the HTTP2 framing layer": pg_net reused an HTTP/2 connection the host had
-- already closed. Measured 2026-12-18: idle 88-100 s failed, 52 s succeeded. The backup host
-- does not help, because its connection goes idle the same way. The event then waited for the
-- one-minute cron.
--
-- Every 30 seconds this GETs a small static file (served from the CDN cache, no function runs)
-- from each dispatch host, so no connection is idle long enough to break. Without the Vault
-- secret crm_dispatch_url the function does nothing. Old pg_cron run records are pruned daily.

create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.crm_dispatch_keepalive()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text;
  v_backup text;
  v_host text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'crm_dispatch_url';
  select decrypted_secret into v_backup from vault.decrypted_secrets where name = 'crm_dispatch_url_backup';
  foreach v_host in array array_remove(array[
    substring(v_url from '^https://[^/]+'),
    substring(nullif(v_backup, v_url) from '^https://[^/]+')
  ], null) loop
    perform net.http_get(url := v_host || '/admin/sw.js', timeout_milliseconds := 5000);
  end loop;
exception when others then
  raise warning 'crm_dispatch_keepalive skipped: %', sqlstate;
end $$;

revoke all on function public.crm_dispatch_keepalive() from public, anon, authenticated;

select cron.schedule('crm-dispatch-keepalive', '30 seconds', 'select public.crm_dispatch_keepalive()');
select cron.schedule('crm-cron-history-prune', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '2 days'$$);
