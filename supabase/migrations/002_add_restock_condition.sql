-- Tambahkan kondisi barang pada setiap item restock.
ALTER TABLE public.restock_items
ADD COLUMN IF NOT EXISTS condition text NOT NULL DEFAULT 'brand_new'
CHECK (condition IN ('brand_new', 'preloved'));

CREATE OR REPLACE FUNCTION public.rpc_admin_request_restock(
  p_supplier_name text,
  p_notes text,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_restock_id uuid := gen_random_uuid();
  v_item jsonb;
  v_variant_id uuid;
  v_qty int;
  v_condition text;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Akses ditolak';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal 1 barang untuk pengajuan restock';
  END IF;

  INSERT INTO public.restock_requests (id, requested_by, supplier_name, notes, status)
  VALUES (
    v_restock_id,
    v_uid,
    NULLIF(trim(COALESCE(p_supplier_name, '')), ''),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    'pending_cost'
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_variant_id := (v_item->>'variant_id')::uuid;
    v_qty := (v_item->>'qty')::int;
    v_condition := COALESCE(v_item->>'condition', 'brand_new');

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah barang masuk harus > 0';
    END IF;
    IF v_condition NOT IN ('brand_new', 'preloved') THEN
      RAISE EXCEPTION 'Kondisi barang tidak valid';
    END IF;

    INSERT INTO public.restock_items (restock_id, variant_id, qty, condition)
    VALUES (v_restock_id, v_variant_id, v_qty, v_condition);
  END LOOP;

  RETURN v_restock_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_owner_direct_restock(
  p_supplier_name text,
  p_notes text,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_restock_id uuid := gen_random_uuid();
  v_restock_item_id uuid;
  v_item jsonb;
  v_variant_id uuid;
  v_qty int;
  v_unit_cost bigint;
  v_condition text;
  v_old_qty int;
  v_old_avg bigint;
  v_new_qty int;
  v_new_avg bigint;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Hanya Owner yang dapat melakukan restock beserta harga modal';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal 1 item restock';
  END IF;

  INSERT INTO public.restock_requests (
    id, requested_by, supplier_name, notes, status, confirmed_by, confirmed_at
  ) VALUES (
    v_restock_id,
    v_uid,
    NULLIF(trim(COALESCE(p_supplier_name, '')), ''),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    'completed',
    v_uid,
    now()
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_variant_id := (v_item->>'variant_id')::uuid;
    v_qty := (v_item->>'qty')::int;
    v_unit_cost := (v_item->>'unit_cost')::bigint;
    v_condition := COALESCE(v_item->>'condition', 'brand_new');

    IF v_qty <= 0 OR v_unit_cost < 0 THEN
      RAISE EXCEPTION 'Qty dan harga modal tidak valid';
    END IF;
    IF v_condition NOT IN ('brand_new', 'preloved') THEN
      RAISE EXCEPTION 'Kondisi barang tidak valid';
    END IF;

    SELECT stock_qty INTO v_old_qty
    FROM public.product_variants
    WHERE id = v_variant_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Varian tidak ditemukan';
    END IF;

    SELECT COALESCE(avg_cost_price, 0) INTO v_old_avg
    FROM public.variant_costs WHERE variant_id = v_variant_id;

    v_new_qty := v_old_qty + v_qty;
    IF v_old_qty <= 0 THEN
      v_new_avg := v_unit_cost;
    ELSE
      v_new_avg := ROUND(
        (
          (v_old_qty::numeric * COALESCE(v_old_avg, 0)::numeric)
          + (v_qty::numeric * v_unit_cost::numeric)
        ) / v_new_qty::numeric
      )::bigint;
    END IF;

    UPDATE public.product_variants
    SET stock_qty = v_new_qty, updated_at = now()
    WHERE id = v_variant_id;

    INSERT INTO public.variant_costs (variant_id, avg_cost_price, updated_at)
    VALUES (v_variant_id, v_new_avg, now())
    ON CONFLICT (variant_id) DO UPDATE
    SET avg_cost_price = EXCLUDED.avg_cost_price, updated_at = now();

    v_restock_item_id := gen_random_uuid();
    INSERT INTO public.restock_items (id, restock_id, variant_id, qty, condition)
    VALUES (v_restock_item_id, v_restock_id, v_variant_id, v_qty, v_condition);

    INSERT INTO public.restock_item_costs (restock_item_id, unit_cost, total_cost)
    VALUES (v_restock_item_id, v_unit_cost, v_qty * v_unit_cost);

    INSERT INTO public.stock_movements (
      variant_id, movement_type, qty_change, stock_before, stock_after,
      reference_id, note, created_by
    ) VALUES (
      v_variant_id, 'restock', v_qty, v_old_qty, v_new_qty,
      v_restock_id,
      'Restock ' ||
      CASE WHEN v_condition = 'preloved' THEN 'Preloved' ELSE 'Brand New' END ||
      CASE WHEN COALESCE(trim(p_supplier_name), '') <> ''
        THEN ' dari ' || trim(p_supplier_name)
        ELSE ''
      END,
      v_uid
    );
  END LOOP;

  RETURN v_restock_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_owner_confirm_restock(
  p_restock_id uuid,
  p_item_costs jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req public.restock_requests;
  v_cost_entry jsonb;
  v_unit_cost bigint;
  v_item public.restock_items;
  v_old_qty int;
  v_old_avg bigint;
  v_new_qty int;
  v_new_avg bigint;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Hanya Owner yang dapat mengkonfirmasi harga modal restock';
  END IF;

  SELECT * INTO v_req FROM public.restock_requests WHERE id = p_restock_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengajuan restock tidak ditemukan';
  END IF;
  IF v_req.status <> 'pending_cost' THEN
    RAISE EXCEPTION 'Pengajuan restock sudah diproses';
  END IF;

  FOR v_item IN SELECT * FROM public.restock_items WHERE restock_id = p_restock_id LOOP
    v_unit_cost := NULL;
    FOR v_cost_entry IN SELECT * FROM jsonb_array_elements(p_item_costs) LOOP
      IF (v_cost_entry->>'restock_item_id')::uuid = v_item.id THEN
        v_unit_cost := (v_cost_entry->>'unit_cost')::bigint;
        EXIT;
      END IF;
    END LOOP;

    IF v_unit_cost IS NULL OR v_unit_cost < 0 THEN
      RAISE EXCEPTION 'Harga modal per item harus diisi valid';
    END IF;

    SELECT stock_qty INTO v_old_qty
    FROM public.product_variants WHERE id = v_item.variant_id FOR UPDATE;

    SELECT COALESCE(avg_cost_price, 0) INTO v_old_avg
    FROM public.variant_costs WHERE variant_id = v_item.variant_id;

    v_new_qty := v_old_qty + v_item.qty;
    IF v_old_qty <= 0 THEN
      v_new_avg := v_unit_cost;
    ELSE
      v_new_avg := ROUND(
        (
          (v_old_qty::numeric * COALESCE(v_old_avg, 0)::numeric)
          + (v_item.qty::numeric * v_unit_cost::numeric)
        ) / v_new_qty::numeric
      )::bigint;
    END IF;

    UPDATE public.product_variants
    SET stock_qty = v_new_qty, updated_at = now()
    WHERE id = v_item.variant_id;

    INSERT INTO public.variant_costs (variant_id, avg_cost_price, updated_at)
    VALUES (v_item.variant_id, v_new_avg, now())
    ON CONFLICT (variant_id) DO UPDATE
    SET avg_cost_price = EXCLUDED.avg_cost_price, updated_at = now();

    INSERT INTO public.restock_item_costs (restock_item_id, unit_cost, total_cost)
    VALUES (v_item.id, v_unit_cost, v_item.qty * v_unit_cost);

    INSERT INTO public.stock_movements (
      variant_id, movement_type, qty_change, stock_before, stock_after,
      reference_id, note, created_by
    ) VALUES (
      v_item.variant_id, 'restock', v_item.qty, v_old_qty, v_new_qty,
      p_restock_id,
      'Konfirmasi restock ' ||
      CASE WHEN v_item.condition = 'preloved' THEN 'Preloved' ELSE 'Brand New' END ||
      CASE WHEN v_req.supplier_name IS NOT NULL
        THEN ' (' || v_req.supplier_name || ')'
        ELSE ''
      END,
      v_uid
    );
  END LOOP;

  UPDATE public.restock_requests
  SET status = 'completed', confirmed_by = v_uid, confirmed_at = now()
  WHERE id = p_restock_id;
END;
$$;
