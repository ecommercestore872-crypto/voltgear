-- Local proof for admin_update_order / admin_create_order. Runs on a throwaway
-- Postgres only (see run-local.sh). Any failed expectation raises and stops.

create function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'ASSERT FAILED: %', msg; end if;
end $$;

create function pg_temp.expect_error(stmt text, pat text) returns void language plpgsql as $$
declare failed boolean := false;
begin
  begin
    execute stmt;
  exception when others then
    failed := true;
    if sqlerrm not like pat then
      raise exception 'WRONG ERROR (wanted %): %', pat, sqlerrm;
    end if;
  end;
  if not failed then raise exception 'EXPECTED ERROR % BUT SUCCEEDED: %', pat, stmt; end if;
end $$;

create function pg_temp.qty(s text) returns integer language sql as $$ select quantity from public.products where slug = s $$;
create function pg_temp.ver(o text) returns integer language sql as $$ select version from public.orders where order_id = o $$;

insert into public.products (name, slug, category, price, quantity, stock_status) values
  ('P1', 'p1', 'x', 1000, 10, 'in-stock'),
  ('P2', 'p2', 'x', 500, 1, 'low-stock'),
  ('P3', 'p3', 'x', 300, null, 'in-stock');
insert into public.product_variants (product_id, key, name, price)
  select id, 'red', 'Red', 550 from public.products where slug = 'p2';

-- 1. create: totals, stock, source, history, audit, no Meta outbox row
select public.admin_create_order('T-1', 'whatsapp',
  '{"name":"Ali Khan","phone":"+923001234567","address":"House 1, Street 2","city":"Lahore"}'::jsonb,
  250, 100,
  '[{"slug":"p1","name":"P1","price":1000,"quantity":2,"lineTotal":2000}]'::jsonb,
  'key-00000001', 'fp-1', 'tester');
do $$ declare o public.orders%rowtype; begin
  select * into o from public.orders where order_id = 'T-1';
  perform pg_temp.assert(o.subtotal = 2000 and o.total = 2150 and o.discount = 100 and o.shipping = 250, 'create totals');
  perform pg_temp.assert(o.source = 'whatsapp' and o.payment = 'cod' and o.status = 'new' and o.is_demo = false and o.version = 1, 'create fields');
  perform pg_temp.assert(pg_temp.qty('p1') = 8, 'create takes stock');
  perform pg_temp.assert((select count(*) from public.order_status_history where order_id = o.id) = 1, 'create history');
  perform pg_temp.assert((select count(*) from public.order_audit_log where order_id = o.id and field = 'order.created' and actor = 'tester') = 1, 'create audit');
  perform pg_temp.assert((select count(*) from public.meta_purchase_outbox) = 0, 'no meta outbox row');
end $$;

-- 2. idempotency
do $$ declare r jsonb; begin
  r := public.admin_create_order('T-1b', 'whatsapp',
    '{"name":"Ali Khan","phone":"+923001234567","address":"House 1, Street 2","city":"Lahore"}'::jsonb,
    250, 100, '[{"slug":"p1","name":"P1","price":1000,"quantity":2,"lineTotal":2000}]'::jsonb,
    'key-00000001', 'fp-1', 'tester');
  perform pg_temp.assert((r->>'replayed')::boolean and r->>'order_id' = 'T-1', 'replay returns first order');
  perform pg_temp.assert((select count(*) from public.orders where idempotency_key = 'key-00000001') = 1, 'one order per key');
  perform pg_temp.assert(pg_temp.qty('p1') = 8, 'replay does not take stock again');
end $$;
select pg_temp.expect_error($q$select public.admin_create_order('T-1c','whatsapp','{}'::jsonb,0,0,'[{"slug":"p1","name":"P1","price":1000,"quantity":1,"lineTotal":1000}]'::jsonb,'key-00000001','fp-OTHER','t')$q$, '%IDEMPOTENCY_CONFLICT%');

-- 3. edit quantity 2 -> 5
select public.admin_update_order('T-1', 1, $p${
  "notesOnly": false, "customer": {"name":"Ali Khan","city":"Karachi"},
  "items": [{"slug":"p1","name":"P1","price":1000,"quantity":5,"lineTotal":5000}],
  "shipping": 250, "discount": 100, "subtotal": 5000, "total": 5150, "status": null,
  "audit": [{"field":"item.p1.quantity","oldValue":2,"newValue":5},{"field":"customer.city","oldValue":"Lahore","newValue":"Karachi"}]
}$p$::jsonb, 'tester');
do $$ declare o public.orders%rowtype; begin
  select * into o from public.orders where order_id = 'T-1';
  perform pg_temp.assert(pg_temp.qty('p1') = 5, 'qty up takes stock');
  perform pg_temp.assert(o.version = 2 and o.total = 5150 and o.subtotal = 5000, 'version and totals');
  perform pg_temp.assert(o.customer->>'city' = 'Karachi' and o.customer->>'phone' = '+923001234567', 'customer merged, phone kept');
  perform pg_temp.assert((select count(*) from public.order_audit_log where order_id = o.id and field = 'item.p1.quantity' and old_value = '2'::jsonb and new_value = '5'::jsonb) = 1, 'audit row');
  perform pg_temp.assert((select count(distinct change_id) from public.order_audit_log where order_id = o.id and field in ('item.p1.quantity','customer.city')) = 1, 'one change id');
end $$;

-- 4. add an untracked product
select public.admin_update_order('T-1', 2, $p${
  "notesOnly": false, "customer": {},
  "items": [{"slug":"p1","name":"P1","price":1000,"quantity":5,"lineTotal":5000},{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300}],
  "shipping": 250, "discount": 100, "subtotal": 5300, "total": 5450, "status": null, "audit": []
}$p$::jsonb, 'tester');
do $$ begin
  perform pg_temp.assert(pg_temp.qty('p1') = 5 and pg_temp.qty('p3') is null, 'untracked product untouched');
  perform pg_temp.assert(pg_temp.ver('T-1') = 3, 'version 3');
end $$;

-- 5. remove p1: stock comes back
select public.admin_update_order('T-1', 3, $p${
  "notesOnly": false, "customer": {},
  "items": [{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300}],
  "shipping": 250, "discount": 100, "subtotal": 300, "total": 450, "status": null, "audit": []
}$p$::jsonb, 'tester');
do $$ begin
  perform pg_temp.assert(pg_temp.qty('p1') = 10, 'remove returns stock');
  perform pg_temp.assert((select count(*) from public.order_items oi join public.orders o on o.id = oi.order_id where o.order_id = 'T-1') = 1, 'one item left');
end $$;

-- 6. not enough stock rolls everything back
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 4, $p${
  "notesOnly": false, "customer": {"city":"Nowhere"},
  "items": [{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300},{"slug":"p2","name":"P2","price":500,"quantity":2,"lineTotal":1000}],
  "shipping": 250, "discount": 100, "subtotal": 1300, "total": 1450, "status": null, "audit": []
}$p$::jsonb, 't')$q$, '%Insufficient stock for p2%');
do $$ begin
  perform pg_temp.assert(pg_temp.qty('p2') = 1 and pg_temp.ver('T-1') = 4, 'failed edit changed nothing');
  perform pg_temp.assert((select customer->>'city' from public.orders where order_id = 'T-1') = 'Karachi', 'customer unchanged after failure');
end $$;

-- 6b. variant price used, last unit taken, then given back
select public.admin_update_order('T-1', 4, $p${
  "notesOnly": false, "customer": {},
  "items": [{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300},{"slug":"p2","name":"P2","price":550,"quantity":1,"variantKey":"red","variantName":"Red","lineTotal":550}],
  "shipping": 250, "discount": 100, "subtotal": 850, "total": 1000, "status": null, "audit": []
}$p$::jsonb, 'tester');
do $$ begin
  perform pg_temp.assert(pg_temp.qty('p2') = 0 and (select stock_status from public.products where slug = 'p2') = 'out-of-stock', 'last unit taken');
end $$;
select public.admin_update_order('T-1', 5, $p${
  "notesOnly": false, "customer": {},
  "items": [{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300}],
  "shipping": 250, "discount": 100, "subtotal": 300, "total": 450, "status": null, "audit": []
}$p$::jsonb, 'tester');
do $$ begin
  perform pg_temp.assert(pg_temp.qty('p2') = 1 and (select stock_status from public.products where slug = 'p2') = 'low-stock', 'unit returned and status fixed');
end $$;

-- 7. stale version
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 4, '{"notesOnly":true,"customer":{"note":"x"}}'::jsonb, 't')$q$, '%changed since you opened it%');

-- 8. tampering
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 6, $p${"notesOnly":false,"customer":{},"items":[{"slug":"p3","name":"P3","price":299,"quantity":1,"lineTotal":299}],"shipping":250,"discount":0,"subtotal":299,"total":549,"audit":[]}$p$::jsonb,'t')$q$, '%Price changed for p3%');
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 6, $p${"notesOnly":false,"customer":{},"items":[{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300}],"shipping":250,"discount":0,"subtotal":300,"total":1,"audit":[]}$p$::jsonb,'t')$q$, '%Totals do not match%');
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 6, $p${"notesOnly":false,"customer":{},"items":[{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300}],"shipping":250,"discount":400,"subtotal":300,"total":150,"audit":[]}$p$::jsonb,'t')$q$, '%Discount exceeds subtotal%');
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 6, $p${"notesOnly":false,"customer":{},"items":[{"slug":"p1","name":"P1","price":900,"quantity":1,"lineTotal":900}],"shipping":0,"discount":0,"subtotal":900,"total":900,"audit":[]}$p$::jsonb,'t')$q$, '%Price changed for p1%');
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 6, '{"notesOnly":false,"customer":{},"items":[],"shipping":0,"discount":0,"subtotal":0,"total":0,"audit":[]}'::jsonb,'t')$q$, '%at least one item%');

-- 9. locked after PostEx booking; the trigger moves the version; note still editable
update public.orders set postex_tracking_number = 'TRK1', postex_booking_state = 'confirmed' where order_id = 'T-1';
do $$ begin perform pg_temp.assert(pg_temp.ver('T-1') = 7, 'other writers bump version'); end $$;
select pg_temp.expect_error($q$select public.admin_update_order('T-1', 7, '{"notesOnly":false,"customer":{"city":"Quetta"},"items":[{"slug":"p3","name":"P3","price":300,"quantity":1,"lineTotal":300}],"shipping":250,"discount":100,"subtotal":300,"total":450,"audit":[]}'::jsonb,'t')$q$, '%Order is locked%');
select public.admin_update_order('T-1', 7, '{"notesOnly":true,"customer":{"note":"Call first"},"audit":[{"field":"customer.note","oldValue":"","newValue":"Call first"}]}'::jsonb, 'tester');
do $$ declare c jsonb; begin
  select customer into c from public.orders where order_id = 'T-1';
  perform pg_temp.assert(c->>'note' = 'Call first' and c->>'name' = 'Ali Khan' and c->>'city' = 'Karachi', 'only the note changed');
end $$;

-- 10. cancel restores stock once; edit on a cancelled order is refused
select public.admin_create_order('T-2', 'phone',
  '{"name":"Sara Ahmed","phone":"+923111234567","address":"Flat 4, Block B","city":"Karachi"}'::jsonb,
  0, 0, '[{"slug":"p1","name":"P1","price":1000,"quantity":3,"lineTotal":3000}]'::jsonb, 'key-00000002', 'fp-2', 'tester');
do $$ begin perform pg_temp.assert(pg_temp.qty('p1') = 7, 'second order takes stock'); end $$;
select public.admin_update_order('T-2', 1, $p${"notesOnly":false,"customer":{},"items":[{"slug":"p1","name":"P1","price":1000,"quantity":4,"lineTotal":4000}],"shipping":0,"discount":0,"subtotal":4000,"total":4000,"audit":[]}$p$::jsonb, 'tester');
do $$ declare r jsonb; begin
  perform pg_temp.assert(pg_temp.qty('p1') = 6, 'edit before cancel');
  r := public.cancel_order_restore_inventory('T-2', 'customer cancelled');
  perform pg_temp.assert(pg_temp.qty('p1') = 10 and not (r->>'replayed')::boolean, 'cancel restores stock');
  r := public.cancel_order_restore_inventory('T-2', 'again');
  perform pg_temp.assert(pg_temp.qty('p1') = 10 and (r->>'replayed')::boolean, 'second cancel restores nothing');
end $$;
select pg_temp.expect_error($q$select public.admin_update_order('T-2', 3, '{"notesOnly":false,"customer":{},"items":[{"slug":"p1","name":"P1","price":1000,"quantity":1,"lineTotal":1000}],"shipping":0,"discount":0,"subtotal":1000,"total":1000,"audit":[]}'::jsonb,'t')$q$, '%Order is locked%');

-- 11. an order that never reserved stock does not touch stock
select public.admin_create_order('T-3', 'other',
  '{"name":"Bilal Raza","phone":"+923211234567","address":"Street 9, Sector F","city":"Islamabad"}'::jsonb,
  0, 0, '[{"slug":"p1","name":"P1","price":1000,"quantity":1,"lineTotal":1000}]'::jsonb, 'key-00000003', 'fp-3', 'tester');
update public.orders set inventory_reserved = false where order_id = 'T-3';
select public.admin_update_order('T-3', 1, $p${"notesOnly":false,"customer":{},"items":[{"slug":"p1","name":"P1","price":1000,"quantity":3,"lineTotal":3000}],"shipping":0,"discount":0,"subtotal":3000,"total":3000,"audit":[]}$p$::jsonb, 'tester');
do $$ begin perform pg_temp.assert(pg_temp.qty('p1') = 9, 'unreserved order leaves stock alone'); end $$;

-- 12. only the server (service_role) may call the commands or read the audit table
do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated'] loop
    perform pg_temp.assert(not has_function_privilege(r, 'public.admin_update_order(text,integer,jsonb,text)', 'execute'), r || ' cannot edit');
    perform pg_temp.assert(not has_function_privilege(r, 'public.admin_create_order(text,text,jsonb,numeric,numeric,jsonb,text,text,text)', 'execute'), r || ' cannot create');
    perform pg_temp.assert(not has_table_privilege(r, 'public.order_audit_log', 'select'), r || ' cannot read audit');
    perform pg_temp.assert(not has_table_privilege(r, 'public.order_audit_log', 'insert'), r || ' cannot write audit');
  end loop;
  perform pg_temp.assert(has_function_privilege('service_role', 'public.admin_update_order(text,integer,jsonb,text)', 'execute'), 'service_role can edit');
  perform pg_temp.assert(has_function_privilege('service_role', 'public.admin_create_order(text,text,jsonb,numeric,numeric,jsonb,text,text,text)', 'execute'), 'service_role can create');
  perform pg_temp.assert((select relrowsecurity from pg_class where oid = 'public.order_audit_log'::regclass), 'audit table has RLS');
end $$;

-- 13. website checkout still works and gets the defaults
select public.checkout_place_order('T-WEB', '{"name":"Web Buyer","email":"w@x.pk","phone":"+923001112222","address":"Somewhere 12","city":"Lahore"}'::jsonb,
  'cod', 1000, 250, 1250, 0, null, false,
  '[{"slug":"p1","name":"P1","price":1000,"quantity":1,"lineTotal":1000}]'::jsonb, 'web-key-0001', 'web-fp');
do $$ declare o public.orders%rowtype; begin
  select * into o from public.orders where order_id = 'T-WEB';
  perform pg_temp.assert(o.source = 'website' and o.version = 1 and o.status = 'new', 'checkout order defaults');
  perform pg_temp.assert(pg_temp.qty('p1') = 8, 'checkout still decrements stock');
end $$;

select 'ALL SCENARIOS PASSED' as result;
