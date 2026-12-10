#!/usr/bin/env bash
# Throwaway local Postgres proof for the admin order functions.
# Never connects to Supabase or production. Creates and deletes its own cluster.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
TMP="$(mktemp -d)"
PORT=$((20000 + RANDOM % 20000))
export PGHOST="$TMP" PGPORT="$PORT" PGUSER=postgres PGDATABASE=ordertest
AS=""
if [ "$(id -u)" = "0" ]; then AS="runuser -u nobody --"; chown nobody "$TMP"; chmod 755 "$TMP"; fi
cleanup() { $AS "$PGBIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1; rm -rf "$TMP"; }
trap cleanup EXIT

$AS "$PGBIN/initdb" -D "$TMP/data" -U postgres --auth=trust >/dev/null || exit 1
$AS "$PGBIN/pg_ctl" -D "$TMP/data" -o "-k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null || { cat "$TMP/log"; exit 1; }
psql -q -d postgres -c "create database ordertest" || exit 1
psql -q -v ON_ERROR_STOP=1 <<'SQL' || exit 1
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema if not exists auth; create schema if not exists storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create function auth.role() returns text language sql as $$ select 'anon'::text $$;
create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
grant usage on schema public, auth to anon, authenticated, service_role;
SQL

MODE="${1:-all}"
apply() {
  if ! psql -q -v ON_ERROR_STOP=1 -f "$1" >"$TMP/apply.log" 2>&1; then
    echo "FAILED applying $(basename "$1")"; tail -5 "$TMP/apply.log"; return 1
  fi
}
SKIPPED=""
for f in "$ROOT"/supabase/migrations/*.sql; do
  case "$(basename "$f")" in 20261210*) continue;; esac
  if ! apply "$f"; then SKIPPED="$SKIPPED $(basename "$f")"; fi
done
[ -n "$SKIPPED" ] && echo "NOTE: older migrations that did not apply locally:$SKIPPED"
apply "$ROOT"/supabase/migrations/20261210000000_admin_order_management.sql || { echo "RESULT: FAIL (new migration)"; exit 1; }
psql -q -v ON_ERROR_STOP=1 -f "$ROOT/scripts/db-test/order-management.sql" 2>&1 | grep -v "^$" | tail -40
RC=${PIPESTATUS[0]}
if [ "$RC" -ne 0 ]; then echo "RESULT: FAIL"; exit 1; fi
if [ -f "$ROOT/scripts/db-test/concurrency.sh" ]; then bash "$ROOT/scripts/db-test/concurrency.sh" || { echo "RESULT: FAIL (concurrency)"; exit 1; }; fi
echo "RESULT: PASS"
