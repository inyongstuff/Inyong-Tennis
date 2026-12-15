-- ============================================================================
-- KasBulan Tennis Inventory & Profit Projection - Initial Supabase Migration
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES (User Roles: owner | admin)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. CATEGORIES & BRANDS
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. PRODUCTS & VARIANTS
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text,
  variant_name text NOT NULL DEFAULT 'Standard',
  stock_qty int NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  min_stock_threshold int NOT NULL DEFAULT 1 CHECK (min_stock_threshold >= 0),
  selling_price bigint NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  condition text NOT NULL DEFAULT 'brand_new'
    CHECK (condition IN ('brand_new', 'preloved')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, variant_name)
);

-- 4. VARIANT COSTS (ISOLATED FOR OWNER ONLY)
CREATE TABLE IF NOT EXISTS public.variant_costs (
  variant_id uuid PRIMARY KEY REFERENCES public.product_variants(id) ON DELETE CASCADE,
  avg_cost_price bigint NOT NULL DEFAULT 0 CHECK (avg_cost_price >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. RESTOCK REQUESTS & ITEMS
CREATE TABLE IF NOT EXISTS public.restock_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid NOT NULL REFERENCES public.profiles(id),
  supplier_name text,
  notes text,
  status text NOT NULL CHECK (status IN ('pending_cost', 'completed', 'cancelled')),
  confirmed_by uuid REFERENCES public.profiles(id),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.restock_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restock_id uuid NOT NULL REFERENCES public.restock_requests(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  qty int NOT NULL CHECK (qty > 0),
  condition text NOT NULL DEFAULT 'brand_new'
    CHECK (condition IN ('brand_new', 'preloved'))
);

-- ISOLATED FOR OWNER ONLY
CREATE TABLE IF NOT EXISTS public.restock_item_costs (
  restock_item_id uuid PRIMARY KEY REFERENCES public.restock_items(id) ON DELETE CASCADE,
  unit_cost bigint NOT NULL CHECK (unit_cost >= 0),
  total_cost bigint NOT NULL CHECK (total_cost >= 0)
);

-- 6. SALES, SALE ITEMS & PAYMENTS
CREATE TABLE IF NOT EXISTS public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no text NOT NULL UNIQUE,
  customer_name text NOT NULL DEFAULT 'Pelanggan Umum',
  payment_method text NOT NULL DEFAULT 'Transfer',
  payment_status text NOT NULL CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
  total_amount bigint NOT NULL CHECK (total_amount >= 0),
  paid_amount bigint NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  notes text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  item_type text NOT NULL CHECK (item_type IN ('product', 'service')),
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  qty int NOT NULL CHECK (qty > 0),
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  subtotal bigint NOT NULL CHECK (subtotal >= 0)
);

-- ISOLATED FOR OWNER ONLY (Snapshots cost at sale time for accurate historical profit)
CREATE TABLE IF NOT EXISTS public.sale_item_costs (
  sale_item_id uuid PRIMARY KEY REFERENCES public.sale_items(id) ON DELETE CASCADE,
  unit_cost_snapshot bigint NOT NULL DEFAULT 0 CHECK (unit_cost_snapshot >= 0)
);

CREATE TABLE IF NOT EXISTS public.sale_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  amount bigint NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL DEFAULT 'Transfer',
  note text,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id),
  paid_at timestamptz NOT NULL DEFAULT now()
);

-- 7. STOCK MOVEMENTS (AUDIT LOG)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  movement_type text NOT NULL CHECK (movement_type IN ('restock', 'sale', 'adjustment', 'initial_import')),
  qty_change int NOT NULL,
  stock_before int NOT NULL,
  stock_after int NOT NULL,
  reference_id uuid,
  note text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Supabase API roles need table privileges; RLS still controls row access.
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products(brand_id);
CREATE INDEX IF NOT EXISTS idx_variants_product ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON public.sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_payment_status ON public.sales(payment_status);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_movements_variant_date ON public.stock_movements(variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_created_at ON public.stock_movements(created_at DESC);

-- ============================================================================
-- ROLE HELPER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles
  WHERE id = auth.uid() AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'owner', false);
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('owner', 'admin'), false);
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.variant_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restock_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restock_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restock_item_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_item_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Staff can view profiles" ON public.profiles
  FOR SELECT USING (public.is_active_staff() OR id = auth.uid());
CREATE POLICY "Owner can manage profiles" ON public.profiles
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Categories & Brands
CREATE POLICY "Staff can view categories" ON public.categories
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Owner can manage categories" ON public.categories
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Staff can view brands" ON public.brands
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Owner can manage brands" ON public.brands
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Products & Variants
CREATE POLICY "Staff can view products" ON public.products
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Owner can manage products" ON public.products
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Staff can view variants" ON public.product_variants
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Owner can manage variants" ON public.product_variants
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- OWNER-ONLY COST TABLES
CREATE POLICY "Owner only variant_costs" ON public.variant_costs
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Owner only restock_item_costs" ON public.restock_item_costs
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Owner only sale_item_costs" ON public.sale_item_costs
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Restocks (staff can read; writes go via RPC or owner)
CREATE POLICY "Staff can view restock_requests" ON public.restock_requests
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Owner can manage restock_requests" ON public.restock_requests
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Staff can view restock_items" ON public.restock_items
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Owner can manage restock_items" ON public.restock_items
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Sales & Payments & Movements (staff can read; writes go via RPC)
CREATE POLICY "Staff can view sales" ON public.sales
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Staff can view sale_items" ON public.sale_items
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Staff can view sale_payments" ON public.sale_payments
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "Staff can view stock_movements" ON public.stock_movements
  FOR SELECT USING (public.is_active_staff());

-- ============================================================================
-- BOOTSTRAP & ATOMIC BUSINESS RPCs
-- ============================================================================

-- Check if any owner already exists (safe public check for setup flow)
CREATE OR REPLACE FUNCTION public.has_any_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'owner');
$$;

-- Bootstrap the very first authenticated user as Owner
CREATE OR REPLACE FUNCTION public.rpc_bootstrap_first_owner(p_full_name text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_profile public.profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  LOCK TABLE public.profiles IN EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.profiles) THEN
    RAISE EXCEPTION 'Owner sudah terdaftar. Silakan minta Owner menambahkan akun Anda.';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  INSERT INTO public.profiles (id, email, full_name, role, is_active)
  VALUES (v_uid, COALESCE(v_email, ''), COALESCE(NULLIF(trim(p_full_name), ''), 'Owner'), 'owner', true)
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

-- Create Sale (Multi-item physical + service, partial/unpaid support, atomic stock deduction)
CREATE OR REPLACE FUNCTION public.rpc_create_sale(
  p_customer_name text,
  p_payment_method text,
  p_paid_amount bigint,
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
  v_sale_id uuid := gen_random_uuid();
  v_invoice_no text;
  v_total_amount bigint := 0;
  v_paid_amount bigint := GREATEST(0, COALESCE(p_paid_amount, 0));
  v_status text;
  v_item jsonb;
  v_item_id uuid;
  v_item_type text;
  v_variant_id uuid;
  v_qty int;
  v_unit_price bigint;
  v_subtotal bigint;
  v_item_name text;
  v_stock_before int;
  v_stock_after int;
  v_avg_cost bigint;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Akses ditolak: akun tidak aktif';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal harus ada 1 item dalam transaksi';
  END IF;

  -- Calculate total first
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'qty')::int;
    v_unit_price := (v_item->>'unit_price')::bigint;
    IF v_qty <= 0 OR v_unit_price < 0 THEN
      RAISE EXCEPTION 'Qty dan harga harus valid';
    END IF;
    v_total_amount := v_total_amount + (v_qty * v_unit_price);
  END LOOP;

  IF v_paid_amount > v_total_amount THEN
    v_paid_amount := v_total_amount;
  END IF;

  IF v_total_amount = 0 OR v_paid_amount >= v_total_amount THEN
    v_status := 'paid';
  ELSIF v_paid_amount > 0 THEN
    v_status := 'partial';
  ELSE
    v_status := 'unpaid';
  END IF;

  v_invoice_no := 'INV-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(v_sale_id::text, '-', ''), 1, 5));

  INSERT INTO public.sales (
    id, invoice_no, customer_name, payment_method, payment_status,
    total_amount, paid_amount, notes, created_by
  ) VALUES (
    v_sale_id,
    v_invoice_no,
    COALESCE(NULLIF(trim(p_customer_name), ''), 'Pelanggan Umum'),
    COALESCE(NULLIF(trim(p_payment_method), ''), 'Transfer'),
    v_status,
    v_total_amount,
    v_paid_amount,
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    v_uid
  );

  -- Process items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_item_id := gen_random_uuid();
    v_item_type := COALESCE(v_item->>'item_type', 'product');
    v_qty := (v_item->>'qty')::int;
    v_unit_price := (v_item->>'unit_price')::bigint;
    v_subtotal := v_qty * v_unit_price;
    v_item_name := COALESCE(NULLIF(trim(v_item->>'item_name'), ''), 'Item');

    IF v_item_type = 'product' THEN
      v_variant_id := (v_item->>'variant_id')::uuid;
      IF v_variant_id IS NULL THEN
        RAISE EXCEPTION 'variant_id wajib diisi untuk produk fisik';
      END IF;

      SELECT pv.stock_qty, (p.name || CASE WHEN pv.variant_name <> 'Standard' THEN ' - ' || pv.variant_name ELSE '' END)
      INTO v_stock_before, v_item_name
      FROM public.product_variants pv
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = v_variant_id
      FOR UPDATE OF pv;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Varian produk tidak ditemukan';
      END IF;

      IF v_stock_before < v_qty THEN
        RAISE EXCEPTION 'Stok tidak mencukupi untuk % (sisa: %, diminta: %)', v_item_name, v_stock_before, v_qty;
      END IF;

      v_stock_after := v_stock_before - v_qty;

      UPDATE public.product_variants
      SET stock_qty = v_stock_after, updated_at = now()
      WHERE id = v_variant_id;

      SELECT COALESCE(avg_cost_price, 0) INTO v_avg_cost
      FROM public.variant_costs WHERE variant_id = v_variant_id;

      INSERT INTO public.sale_items (id, sale_id, item_type, variant_id, item_name, qty, unit_price, subtotal)
      VALUES (v_item_id, v_sale_id, 'product', v_variant_id, v_item_name, v_qty, v_unit_price, v_subtotal);

      INSERT INTO public.sale_item_costs (sale_item_id, unit_cost_snapshot)
      VALUES (v_item_id, COALESCE(v_avg_cost, 0));

      INSERT INTO public.stock_movements (
        variant_id, movement_type, qty_change, stock_before, stock_after,
        reference_id, note, created_by
      ) VALUES (
        v_variant_id, 'sale', -v_qty, v_stock_before, v_stock_after,
        v_sale_id, 'Penjualan ' || v_invoice_no || ' (' || COALESCE(NULLIF(trim(p_customer_name), ''), 'Umum') || ')', v_uid
      );
    ELSE
      INSERT INTO public.sale_items (id, sale_id, item_type, variant_id, item_name, qty, unit_price, subtotal)
      VALUES (v_item_id, v_sale_id, 'service', NULL, v_item_name, v_qty, v_unit_price, v_subtotal);

      INSERT INTO public.sale_item_costs (sale_item_id, unit_cost_snapshot)
      VALUES (v_item_id, 0);
    END IF;
  END LOOP;

  IF v_paid_amount > 0 THEN
    INSERT INTO public.sale_payments (sale_id, amount, payment_method, note, recorded_by)
    VALUES (
      v_sale_id,
      v_paid_amount,
      COALESCE(NULLIF(trim(p_payment_method), ''), 'Transfer'),
      CASE WHEN v_status = 'paid' THEN 'Pembayaran lunas' ELSE 'Pembayaran DP' END,
      v_uid
    );
  END IF;

  RETURN v_sale_id;
END;
$$;

-- Record subsequent payment for DP / Unpaid sales
CREATE OR REPLACE FUNCTION public.rpc_record_sale_payment(
  p_sale_id uuid,
  p_amount bigint,
  p_payment_method text,
  p_note text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sale public.sales;
  v_new_paid bigint;
  v_new_status text;
  v_applied_amount bigint;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Akses ditolak';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Nominal pembayaran harus lebih dari 0';
  END IF;

  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi penjualan tidak ditemukan';
  END IF;

  IF v_sale.payment_status = 'paid' THEN
    RAISE EXCEPTION 'Transaksi sudah lunas';
  END IF;

  v_applied_amount := LEAST(p_amount, v_sale.total_amount - v_sale.paid_amount);
  v_new_paid := v_sale.paid_amount + v_applied_amount;
  v_new_status := CASE WHEN v_new_paid >= v_sale.total_amount THEN 'paid' ELSE 'partial' END;

  INSERT INTO public.sale_payments (sale_id, amount, payment_method, note, recorded_by)
  VALUES (
    p_sale_id,
    v_applied_amount,
    COALESCE(NULLIF(trim(p_payment_method), ''), 'Transfer'),
    NULLIF(trim(COALESCE(p_note, '')), ''),
    v_uid
  );

  UPDATE public.sales
  SET paid_amount = v_new_paid, payment_status = v_new_status
  WHERE id = p_sale_id;
END;
$$;

-- Admin requests restock (qty only, pending owner cost confirmation)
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

-- Owner direct restock with automatic Weighted Average Cost (WAC)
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
  v_condition text;
  v_unit_cost bigint;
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
      v_new_avg := ROUND(((v_old_qty::numeric * COALESCE(v_old_avg, 0)::numeric) + (v_qty::numeric * v_unit_cost::numeric)) / v_new_qty::numeric)::bigint;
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
      CASE WHEN COALESCE(trim(p_supplier_name), '') <> '' THEN ' dari ' || trim(p_supplier_name) ELSE '' END,
      v_uid
    );
  END LOOP;

  RETURN v_restock_id;
END;
$$;

-- Owner confirms pending Admin restock request & inputs unit costs (calculates WAC)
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
  v_restock_item_id uuid;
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
      v_new_avg := ROUND(((v_old_qty::numeric * COALESCE(v_old_avg, 0)::numeric) + (v_item.qty::numeric * v_unit_cost::numeric)) / v_new_qty::numeric)::bigint;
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
      CASE WHEN v_req.supplier_name IS NOT NULL THEN ' (' || v_req.supplier_name || ')' ELSE '' END,
      v_uid
    );
  END LOOP;

  UPDATE public.restock_requests
  SET status = 'completed', confirmed_by = v_uid, confirmed_at = now()
  WHERE id = p_restock_id;
END;
$$;

-- Cancel pending restock request
CREATE OR REPLACE FUNCTION public.rpc_cancel_restock(p_restock_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Hanya Owner yang dapat membatalkan pengajuan';
  END IF;
  UPDATE public.restock_requests
  SET status = 'cancelled', confirmed_by = auth.uid(), confirmed_at = now()
  WHERE id = p_restock_id AND status = 'pending_cost';
END;
$$;

-- Stock Opname / Adjustment
CREATE OR REPLACE FUNCTION public.rpc_adjust_stock(
  p_variant_id uuid,
  p_new_qty int,
  p_note text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_old_qty int;
  v_diff int;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Akses ditolak';
  END IF;

  IF p_new_qty < 0 THEN
    RAISE EXCEPTION 'Stok tidak boleh negatif';
  END IF;

  SELECT stock_qty INTO v_old_qty
  FROM public.product_variants WHERE id = p_variant_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Varian tidak ditemukan';
  END IF;

  v_diff := p_new_qty - v_old_qty;
  IF v_diff = 0 THEN
    RETURN;
  END IF;

  UPDATE public.product_variants
  SET stock_qty = p_new_qty, updated_at = now()
  WHERE id = p_variant_id;

  INSERT INTO public.stock_movements (
    variant_id, movement_type, qty_change, stock_before, stock_after,
    note, created_by
  ) VALUES (
    p_variant_id, 'adjustment', v_diff, v_old_qty, p_new_qty,
    COALESCE(NULLIF(trim(COALESCE(p_note, '')), ''), 'Koreksi stok opname'),
    v_uid
  );
END;
$$;

-- ============================================================================
-- SEED DEFAULT CATEGORIES & TENNIS BRANDS
-- ============================================================================

INSERT INTO public.categories (name, slug, sort_order) VALUES
  ('Raket', 'raket', 1),
  ('Sepatu', 'sepatu', 2),
  ('Bola', 'bola', 3),
  ('Senar', 'senar', 4),
  ('Tas', 'tas', 5),
  ('Grip & Aksesoris', 'grip-aksesoris', 6),
  ('Lainnya', 'lainnya', 7)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.brands (name) VALUES
  ('Wilson'),
  ('Babolat'),
  ('Yonex'),
  ('Head'),
  ('Asics'),
  ('Nike'),
  ('Dunlop'),
  ('Tecnifibre'),
  ('Prince'),
  ('Lainnya')
ON CONFLICT (name) DO NOTHING;
