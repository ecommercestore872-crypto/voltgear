-- Admin order management: order source, edit version, audit log, and two
-- server-only commands (edit order, create manual order). Additive only.
-- Rollback notes are in docs/superpowers/plans/2026-12-10-admin-order-management-production-runbook.md

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'website',
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_source_check') THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_source_check
      CHECK (source IN ('website','whatsapp','instagram','facebook','phone','other'));
  END IF;
END $$;

-- Any writer that changes the parts of an order an editor cares about moves the
-- version, so a stale edit form is refused. A writer that sets version itself
-- (the commands below) is left alone.
CREATE OR REPLACE FUNCTION public.orders_bump_version()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.version = OLD.version AND
     (NEW.status, NEW.customer, NEW.subtotal, NEW.shipping, NEW.discount, NEW.total,
      NEW.postex_booking_state, NEW.postex_tracking_number)
     IS DISTINCT FROM
     (OLD.status, OLD.customer, OLD.subtotal, OLD.shipping, OLD.discount, OLD.total,
      OLD.postex_booking_state, OLD.postex_tracking_number) THEN
    NEW.version := OLD.version + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_bump_version ON public.orders;
CREATE TRIGGER orders_bump_version BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_bump_version();

CREATE TABLE IF NOT EXISTS public.order_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  change_id uuid NOT NULL,
  order_id uuid NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
  field text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_audit_log_order_idx ON public.order_audit_log (order_id, created_at DESC);
ALTER TABLE public.order_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.order_audit_log TO service_role;

-- Edit an order. The plan was built by the server (prices, totals); this function
-- locks the order and the affected products, re-checks everything, and writes
-- order, items, stock, history and audit rows in one transaction.
CREATE OR REPLACE FUNCTION public.admin_update_order(
  p_order_id text,
  p_expected_version integer,
  p_plan jsonb,
  p_actor text
) RETURNS jsonb AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_locked boolean;
  v_notes_only boolean := COALESCE((p_plan->>'notesOnly')::boolean, false);
  v_change uuid := gen_random_uuid();
  v_status text := NULLIF(p_plan->>'status', '');
  v_shipping numeric := COALESCE((p_plan->>'shipping')::numeric, 0);
  v_discount numeric := COALESCE((p_plan->>'discount')::numeric, 0);
  v_subtotal numeric := (p_plan->>'subtotal')::numeric;
  v_total numeric := (p_plan->>'total')::numeric;
  v_sum numeric := 0;
  v_count integer := 0;
  line record;
  d record;
  a record;
  v_old_price numeric;
  v_cur_price numeric;
  v_have integer;
  v_after integer;
  v_version integer;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE order_id = trim(p_order_id) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BUSINESS_ERROR: Order not found'; END IF;
  IF v_order.version <> p_expected_version THEN
    RAISE EXCEPTION 'BUSINESS_ERROR: Order changed since you opened it';
  END IF;

  v_locked := v_order.status IN ('shipped', 'delivered', 'cancelled')
    OR v_order.postex_tracking_number IS NOT NULL
    OR v_order.postex_booking_state NOT IN ('not_requested', 'rejected');
  IF v_locked AND NOT v_notes_only THEN
    RAISE EXCEPTION 'BUSINESS_ERROR: Order is locked';
  END IF;

  IF v_notes_only THEN
    UPDATE public.orders
    SET customer = jsonb_set(COALESCE(customer, '{}'::jsonb), '{note}',
          to_jsonb(left(COALESCE(p_plan->'customer'->>'note', ''), 500))),
        version = version + 1
    WHERE id = v_order.id
    RETURNING version INTO v_version;
  ELSE
    IF v_shipping < 0 OR v_discount < 0 THEN RAISE EXCEPTION 'BUSINESS_ERROR: Totals do not match'; END IF;
    IF jsonb_typeof(p_plan->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_plan->'items') = 0 THEN
      RAISE EXCEPTION 'BUSINESS_ERROR: An order needs at least one item';
    END IF;
    IF (SELECT count(*) <> count(DISTINCT (i->>'slug') || '|' || COALESCE(i->>'variantKey', ''))
        FROM jsonb_array_elements(p_plan->'items') i) THEN
      RAISE EXCEPTION 'BUSINESS_ERROR: Duplicate item lines';
    END IF;

    -- Lock every product the old or new items touch, in slug order (same as checkout).
    PERFORM 1 FROM public.products
    WHERE slug IN (
      SELECT slug FROM public.order_items WHERE order_id = v_order.id AND slug IS NOT NULL
      UNION
      SELECT i->>'slug' FROM jsonb_array_elements(p_plan->'items') i
    )
    ORDER BY slug FOR UPDATE;

    FOR line IN
      SELECT i->>'slug' AS slug, NULLIF(i->>'variantKey', '') AS vk,
             (i->>'price')::numeric AS price, (i->>'quantity')::integer AS qty,
             (i->>'lineTotal')::numeric AS lt
      FROM jsonb_array_elements(p_plan->'items') i
    LOOP
      IF line.qty IS NULL OR line.qty < 1 THEN RAISE EXCEPTION 'BUSINESS_ERROR: Invalid quantity for %', line.slug; END IF;
      IF round(line.price * line.qty, 2) <> line.lt THEN RAISE EXCEPTION 'BUSINESS_ERROR: Totals do not match'; END IF;
      v_sum := v_sum + line.lt;
      v_count := v_count + 1;

      SELECT min(oi.price) INTO v_old_price FROM public.order_items oi
      WHERE oi.order_id = v_order.id AND oi.slug = line.slug
        AND COALESCE(oi.variant_key, '') = COALESCE(line.vk, '');
      IF v_old_price IS NOT NULL THEN
        IF line.price <> v_old_price THEN RAISE EXCEPTION 'BUSINESS_ERROR: Price changed for %', line.slug; END IF;
      ELSE
        IF NOT EXISTS (SELECT 1 FROM public.products WHERE slug = line.slug) THEN
          RAISE EXCEPTION 'BUSINESS_ERROR: Product not found for %', line.slug;
        END IF;
        IF line.vk IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM public.products p JOIN public.product_variants pv ON pv.product_id = p.id
          WHERE p.slug = line.slug AND pv.key = line.vk
        ) THEN
          RAISE EXCEPTION 'BUSINESS_ERROR: Variant not found for % %', line.slug, line.vk;
        END IF;
        SELECT COALESCE(pv.price, p.price) INTO v_cur_price
        FROM public.products p
        LEFT JOIN public.product_variants pv ON pv.product_id = p.id AND pv.key = line.vk
        WHERE p.slug = line.slug;
        IF line.price <> v_cur_price THEN RAISE EXCEPTION 'BUSINESS_ERROR: Price changed for %', line.slug; END IF;
      END IF;
    END LOOP;

    IF v_sum <> v_subtotal OR v_subtotal + v_shipping - v_discount <> v_total THEN
      RAISE EXCEPTION 'BUSINESS_ERROR: Totals do not match';
    END IF;
    IF v_discount > v_subtotal THEN RAISE EXCEPTION 'BUSINESS_ERROR: Discount exceeds subtotal'; END IF;

    IF v_status IS NOT NULL THEN
      IF v_status NOT IN ('new', 'processing', 'shipped', 'delivered') THEN
        RAISE EXCEPTION 'BUSINESS_ERROR: Invalid order status';
      END IF;
      IF (CASE v_order.status WHEN 'new' THEN 1 WHEN 'processing' THEN 2 WHEN 'shipped' THEN 3 WHEN 'delivered' THEN 4 ELSE 0 END) >
         (CASE v_status WHEN 'new' THEN 1 WHEN 'processing' THEN 2 WHEN 'shipped' THEN 3 WHEN 'delivered' THEN 4 ELSE 0 END) THEN
        RAISE EXCEPTION 'BUSINESS_ERROR: Order status cannot move backwards';
      END IF;
    END IF;

    -- Stock: only orders that reserved stock, only products with a quantity set.
    IF v_order.inventory_reserved THEN
      FOR d IN
        WITH old_q AS (
          SELECT slug, sum(quantity)::integer AS q FROM public.order_items
          WHERE order_id = v_order.id AND slug IS NOT NULL GROUP BY slug
        ), new_q AS (
          SELECT i->>'slug' AS slug, sum((i->>'quantity')::integer)::integer AS q
          FROM jsonb_array_elements(p_plan->'items') i GROUP BY 1
        )
        SELECT COALESCE(o.slug, n.slug) AS slug, COALESCE(o.q, 0) - COALESCE(n.q, 0) AS delta
        FROM old_q o FULL JOIN new_q n ON n.slug = o.slug
        WHERE COALESCE(o.q, 0) <> COALESCE(n.q, 0)
        ORDER BY 1
      LOOP
        SELECT quantity INTO v_have FROM public.products WHERE slug = d.slug;
        IF FOUND AND v_have IS NOT NULL THEN
          v_after := v_have + d.delta;
          IF v_after < 0 THEN RAISE EXCEPTION 'BUSINESS_ERROR: Insufficient stock for %', d.slug; END IF;
          UPDATE public.products
          SET quantity = v_after,
              stock_status = CASE WHEN v_after <= 0 THEN 'out-of-stock' WHEN v_after <= 5 THEN 'low-stock' ELSE 'in-stock' END
          WHERE slug = d.slug;
        END IF;
      END LOOP;
    END IF;

    DELETE FROM public.order_items WHERE order_id = v_order.id;
    INSERT INTO public.order_items (order_id, slug, name, price, quantity, variant_key, variant_name, variant_sku, line_total)
    SELECT v_order.id, i->>'slug', i->>'name', (i->>'price')::numeric, (i->>'quantity')::integer,
           NULLIF(i->>'variantKey', ''), NULLIF(i->>'variantName', ''), NULLIF(i->>'variantSku', ''),
           (i->>'lineTotal')::numeric
    FROM jsonb_array_elements(p_plan->'items') i;

    UPDATE public.orders
    SET customer = COALESCE(customer, '{}'::jsonb) || COALESCE(p_plan->'customer', '{}'::jsonb),
        subtotal = v_subtotal, shipping = v_shipping, discount = v_discount, total = v_total,
        status = COALESCE(v_status, status),
        status_updated_at = CASE WHEN v_status IS NOT NULL AND v_status <> status THEN now() ELSE status_updated_at END,
        version = version + 1
    WHERE id = v_order.id
    RETURNING version INTO v_version;

    IF v_status IS NOT NULL AND v_status <> v_order.status THEN
      INSERT INTO public.order_status_history (order_id, status, note, at)
      VALUES (v_order.id, v_status, 'Status changed in order edit', now());
    END IF;
  END IF;

  FOR a IN SELECT x->>'field' AS field, x->'oldValue' AS old_v, x->'newValue' AS new_v
           FROM jsonb_array_elements(COALESCE(p_plan->'audit', '[]'::jsonb)) x
  LOOP
    INSERT INTO public.order_audit_log (change_id, order_id, field, old_value, new_value, actor)
    VALUES (v_change, v_order.id, a.field, a.old_v, a.new_v, COALESCE(NULLIF(trim(p_actor), ''), 'admin'));
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'order_id', v_order.order_id, 'version', v_version);
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp;

-- Create an order by hand. Same stock rules as website checkout; never writes a
-- Meta Purchase outbox row. The idempotency key makes a double submit harmless.
CREATE OR REPLACE FUNCTION public.admin_create_order(
  p_order_id text,
  p_source text,
  p_customer jsonb,
  p_shipping numeric,
  p_discount numeric,
  p_items jsonb,
  p_idempotency_key text,
  p_idempotency_fingerprint text,
  p_actor text
) RETURNS jsonb AS $$
DECLARE
  v_existing public.orders%ROWTYPE;
  v_pk uuid;
  v_sum numeric := 0;
  v_subtotal numeric;
  v_total numeric;
  v_actor text := COALESCE(NULLIF(trim(p_actor), ''), 'admin');
  line record;
  d record;
  v_cur_price numeric;
  v_have integer;
  v_after integer;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 8 THEN
    RAISE EXCEPTION 'BUSINESS_ERROR: Idempotency key required';
  END IF;
  IF p_source NOT IN ('website', 'whatsapp', 'instagram', 'facebook', 'phone', 'other') THEN
    RAISE EXCEPTION 'BUSINESS_ERROR: Invalid order source';
  END IF;

  SELECT * INTO v_existing FROM public.orders WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing.idempotency_fingerprint IS DISTINCT FROM p_idempotency_fingerprint THEN
      RAISE EXCEPTION 'BUSINESS_ERROR: IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN jsonb_build_object('ok', true, 'order_id', v_existing.order_id, 'internal_id', v_existing.id, 'replayed', true);
  END IF;

  BEGIN
    IF COALESCE(p_shipping, 0) < 0 OR COALESCE(p_discount, 0) < 0 THEN
      RAISE EXCEPTION 'BUSINESS_ERROR: Totals do not match';
    END IF;
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
      RAISE EXCEPTION 'BUSINESS_ERROR: An order needs at least one item';
    END IF;
    IF (SELECT count(*) <> count(DISTINCT (i->>'slug') || '|' || COALESCE(i->>'variantKey', ''))
        FROM jsonb_array_elements(p_items) i) THEN
      RAISE EXCEPTION 'BUSINESS_ERROR: Duplicate item lines';
    END IF;

    PERFORM 1 FROM public.products
    WHERE slug IN (SELECT i->>'slug' FROM jsonb_array_elements(p_items) i)
    ORDER BY slug FOR UPDATE;

    FOR line IN
      SELECT i->>'slug' AS slug, NULLIF(i->>'variantKey', '') AS vk,
             (i->>'price')::numeric AS price, (i->>'quantity')::integer AS qty,
             (i->>'lineTotal')::numeric AS lt
      FROM jsonb_array_elements(p_items) i
    LOOP
      IF line.qty IS NULL OR line.qty < 1 THEN RAISE EXCEPTION 'BUSINESS_ERROR: Invalid quantity for %', line.slug; END IF;
      IF round(line.price * line.qty, 2) <> line.lt THEN RAISE EXCEPTION 'BUSINESS_ERROR: Totals do not match'; END IF;
      v_sum := v_sum + line.lt;
      IF NOT EXISTS (SELECT 1 FROM public.products WHERE slug = line.slug) THEN
        RAISE EXCEPTION 'BUSINESS_ERROR: Product not found for %', line.slug;
      END IF;
      IF line.vk IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.products p JOIN public.product_variants pv ON pv.product_id = p.id
        WHERE p.slug = line.slug AND pv.key = line.vk
      ) THEN
        RAISE EXCEPTION 'BUSINESS_ERROR: Variant not found for % %', line.slug, line.vk;
      END IF;
      SELECT COALESCE(pv.price, p.price) INTO v_cur_price
      FROM public.products p
      LEFT JOIN public.product_variants pv ON pv.product_id = p.id AND pv.key = line.vk
      WHERE p.slug = line.slug;
      IF line.price <> v_cur_price THEN RAISE EXCEPTION 'BUSINESS_ERROR: Price changed for %', line.slug; END IF;
    END LOOP;

    v_subtotal := v_sum;
    v_total := v_subtotal + COALESCE(p_shipping, 0) - COALESCE(p_discount, 0);
    IF COALESCE(p_discount, 0) > v_subtotal THEN RAISE EXCEPTION 'BUSINESS_ERROR: Discount exceeds subtotal'; END IF;

    FOR d IN
      SELECT i->>'slug' AS slug, sum((i->>'quantity')::integer)::integer AS q
      FROM jsonb_array_elements(p_items) i GROUP BY 1 ORDER BY 1
    LOOP
      SELECT quantity INTO v_have FROM public.products WHERE slug = d.slug;
      IF v_have IS NOT NULL THEN
        v_after := v_have - d.q;
        IF v_after < 0 THEN RAISE EXCEPTION 'BUSINESS_ERROR: Insufficient stock for %', d.slug; END IF;
        UPDATE public.products
        SET quantity = v_after,
            stock_status = CASE WHEN v_after <= 0 THEN 'out-of-stock' WHEN v_after <= 5 THEN 'low-stock' ELSE 'in-stock' END
        WHERE slug = d.slug;
      END IF;
    END LOOP;

    INSERT INTO public.orders (
      order_id, customer, payment, subtotal, shipping, total, discount, status, is_demo,
      inventory_reserved, source, idempotency_key, idempotency_fingerprint
    ) VALUES (
      p_order_id, p_customer, 'cod', v_subtotal, COALESCE(p_shipping, 0), v_total, COALESCE(p_discount, 0),
      'new', false, true, p_source, p_idempotency_key, NULLIF(p_idempotency_fingerprint, '')
    ) RETURNING id INTO v_pk;

    INSERT INTO public.order_status_history (order_id, status, note, at)
    VALUES (v_pk, 'new', 'Order created by admin (' || p_source || ')', now());

    INSERT INTO public.order_items (order_id, slug, name, price, quantity, variant_key, variant_name, variant_sku, line_total)
    SELECT v_pk, i->>'slug', i->>'name', (i->>'price')::numeric, (i->>'quantity')::integer,
           NULLIF(i->>'variantKey', ''), NULLIF(i->>'variantName', ''), NULLIF(i->>'variantSku', ''),
           (i->>'lineTotal')::numeric
    FROM jsonb_array_elements(p_items) i;

    INSERT INTO public.order_audit_log (change_id, order_id, field, old_value, new_value, actor)
    VALUES (gen_random_uuid(), v_pk, 'order.created', NULL,
            jsonb_build_object('source', p_source, 'total', v_total), v_actor);

    RETURN jsonb_build_object('ok', true, 'order_id', p_order_id, 'internal_id', v_pk, 'replayed', false);
  EXCEPTION
    WHEN unique_violation THEN
      IF SQLERRM LIKE '%idx_orders_idempotency_key%' THEN
        SELECT * INTO v_existing FROM public.orders WHERE idempotency_key = p_idempotency_key;
        IF v_existing.idempotency_fingerprint IS DISTINCT FROM p_idempotency_fingerprint THEN
          RAISE EXCEPTION 'BUSINESS_ERROR: IDEMPOTENCY_CONFLICT';
        END IF;
        RETURN jsonb_build_object('ok', true, 'order_id', v_existing.order_id, 'internal_id', v_existing.id, 'replayed', true);
      END IF;
      RAISE;
  END;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.admin_update_order(text, integer, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_order(text, integer, jsonb, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_create_order(text, text, jsonb, numeric, numeric, jsonb, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_order(text, text, jsonb, numeric, numeric, jsonb, text, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.orders_bump_version() FROM PUBLIC, anon, authenticated;
