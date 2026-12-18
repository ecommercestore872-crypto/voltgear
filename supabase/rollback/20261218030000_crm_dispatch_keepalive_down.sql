-- Stop the keep-alive. Kicks keep working; one sent after a long idle gap may again wait
-- for the one-minute cron. pg_cron itself is left installed (other jobs may use it).
select cron.unschedule('crm-dispatch-keepalive');
select cron.unschedule('crm-cron-history-prune');
drop function if exists public.crm_dispatch_keepalive();
