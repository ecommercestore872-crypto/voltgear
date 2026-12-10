#!/usr/bin/env bash
# Two sessions race for the last unit of p2 (quantity 1): an admin manual order
# holds its transaction open while a website checkout tries the same product.
# Exactly one must win. Uses the PG* variables exported by run-local.sh.
set -uo pipefail
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
psql -q -At -c "select 'p2 quantity before: ' || quantity from products where slug='p2'"

psql -q -At >"$TMP/a.out" 2>&1 <<'SQL' &
begin;
select 'A:' || (admin_create_order('RACE-A','phone',
  '{"name":"Race A","phone":"+923001110001","address":"Street 1, Area","city":"Lahore"}'::jsonb, 0, 0,
  '[{"slug":"p2","name":"P2","price":500,"quantity":1,"lineTotal":500}]'::jsonb,
  'race-key-a-001','race-fp-a','tester')->>'order_id');
select pg_sleep(2);
commit;
SQL
PID_A=$!
sleep 0.7
psql -q -At >"$TMP/b.out" 2>&1 <<'SQL'
select 'B:' || (checkout_place_order('RACE-B','{"name":"Race B","email":"b@x.pk","phone":"+923001110002","address":"Street 2, Area","city":"Lahore"}'::jsonb,
  'cod',500,0,500,0,null,false,
  '[{"slug":"p2","name":"P2","price":500,"quantity":1,"lineTotal":500}]'::jsonb,'race-key-b-001','race-fp-b')->>'order_id');
SQL
wait "$PID_A"
cat "$TMP/a.out" "$TMP/b.out"
WON=$(grep -c "^[AB]:RACE" "$TMP/a.out" "$TMP/b.out" | awk -F: '{s+=$2} END {print s}')
LOST=$(grep -ci "insufficient stock" "$TMP/a.out" "$TMP/b.out" | awk -F: '{s+=$2} END {print s}')
QTY=$(psql -q -At -c "select quantity from products where slug='p2'")
echo "winners=$WON stock_errors=$LOST final_quantity=$QTY"
[ "$WON" = "1" ] && [ "$LOST" = "1" ] && [ "$QTY" = "0" ] && echo "CONCURRENCY OK" || { echo "CONCURRENCY FAILED"; exit 1; }
