-- Tambahkan kondisi barang pada setiap varian produk.
ALTER TABLE public.product_variants
ADD COLUMN IF NOT EXISTS condition text NOT NULL DEFAULT 'brand_new'
CHECK (condition IN ('brand_new', 'preloved'));
