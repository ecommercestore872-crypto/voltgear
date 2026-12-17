-- Removes immediate dispatch. Events still go out on the one-minute cron.
drop trigger if exists crm_outbox_kick on public.crm_outbox;
drop function if exists public.crm_outbox_kick();
-- pg_net is left installed: other features may use it.
