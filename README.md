# KasBulan Tennis 2.0 — Inventory & Business Management

Aplikasi web untuk mencatat stok perlengkapan tennis (raket, sepatu, bola, senar, tas, aksesoris) dengan pemisahan hak akses **Owner** & **Admin**, perhitungan **Weighted Average Cost (WAC)**, transaksi penjualan multi-item & jasa pasang senar, piutang DP/tempo, **Import Cepat dari Notes**, serta **Dashboard Ekspektasi Uang**.

## Pembaruan KasBulan Tennis 2.0
- **Halaman Laporan Penjualan:** ringkasan transaksi, nilai penjualan, uang diterima, dan sisa piutang.
- **Filter periode laporan:** 7 hari, 30 hari, atau seluruh transaksi yang tersedia.
- **Export CSV:** unduh rincian transaksi untuk diolah lebih lanjut di Excel atau Google Sheets.
- **Estimasi profit Owner:** dihitung dari snapshot modal per item saat transaksi; tidak ditampilkan kepada Admin.
- **Navigasi Laporan:** tersedia di navigasi desktop dan mobile.
- **Penyegaran identitas aplikasi:** metadata dan layout konten diperbarui.

## Fitur Utama
- **Owner vs Admin (RLS Supabase):** Admin hanya melihat stok & harga jual serta dapat mencatat penjualan atau mengajukan barang masuk (qty). Harga modal dan dashboard profit sepenuhnya terisolasi untuk Owner.
- **Produk Induk & Varian:** Pengelompokan varian ukuran sepatu, grip raket, dan batch stok.
- **Smart Notes Importer:** Paste catatan *Stock Opname* format `- Nama Barang [size] HargaJual (HargaModal)` dengan konversi otomatis satuan ribuan (`× 1.000`) dan penggabungan WAC untuk item duplikat.
- **Export Price List ke Notes:** Ekspor barang dengan stok tersedia ke teks siap dibagikan pelanggan, lengkap dengan kondisi Brand New/Preloved dan harga jual tanpa menampilkan harga modal.
- **Restock & Weighted Average Cost (WAC):** Harga modal rata-rata diperbarui otomatis saat restock.
- **Penjualan Multi-Item, Jasa & Piutang:** Mendukung penjualan barang + jasa (misal pasang senar), diskon/nego harga, serta status Lunas / DP / Belum Lunas.
- **Dashboard Ekspektasi Uang:** Menampilkan modal tertanam, ekspektasi omzet dari sisa stok, estimasi profit & margin, uang masuk aktual, dan sisa piutang.

## Catatan Laporan
Halaman laporan menggunakan maksimal 150 transaksi terbaru yang diambil oleh fungsi data penjualan. Filter "Semua" berarti semua transaksi yang tersedia dalam batas tersebut. Profit yang ditampilkan adalah estimasi profit kotor dan belum mengurangi biaya operasional.

## Cara Setup & Deploy ke Vercel

### 1. Siapkan Database Supabase
1. Buat proyek baru di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** dan jalankan seluruh isi file [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
   - Jika database Supabase sudah pernah dibuat sebelumnya, jalankan juga [`supabase/migrations/002_add_restock_condition.sql`](supabase/migrations/002_add_restock_condition.sql) untuk menambahkan pilihan kondisi **Brand New / Preloved** pada restock.
   - Untuk menyimpan kondisi **Brand New / Preloved** langsung pada produk/varian, jalankan juga [`supabase/migrations/003_add_variant_condition.sql`](supabase/migrations/003_add_variant_condition.sql).
   - Untuk database lama yang belum memberi akses role Supabase, jalankan juga [`supabase/migrations/004_grant_authenticated_tables.sql`](supabase/migrations/004_grant_authenticated_tables.sql).
3. *(Opsional)* Di **Authentication → Providers → Email**, nonaktifkan **Confirm email** jika ingin akun Owner/Admin langsung aktif tanpa verifikasi email.

### 2. Jalankan di Lokal
1. Salin `.env.example` menjadi `.env.local` dan isi variabel Supabase Anda:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```
2. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
3. Buka `http://localhost:3000` dan daftarkan akun **Owner pertama**.

### 3. Deploy ke Vercel
1. Push repository ini ke GitHub/GitLab/Bitbucket.
2. Import repository di [vercel.com](https://vercel.com).
3. Tambahkan 3 Environment Variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) di pengaturan proyek Vercel, lalu klik **Deploy**.
