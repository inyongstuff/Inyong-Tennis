import Link from "next/link";
import {
  Wallet,
  TrendingUp,
  Coins,
  Banknote,
  Clock,
  AlertTriangle,
  ArrowRight,
  Package,
} from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { getNavBadges, getOwnerDashboardData } from "@/lib/queries";
import { getActiveDeviceCounts } from "@/lib/device-sessions";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AppShell } from "@/components/AppShell";
import { ActiveDeviceSummary } from "@/components/ActiveDeviceSummary";
import { formatDateShort, formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const profile = await requireOwner();
  const [data, badges, activeDeviceCounts] = await Promise.all([
    getOwnerDashboardData(),
    getNavBadges(profile.role),
    isSupabaseConfigured() ? getActiveDeviceCounts() : Promise.resolve({}),
  ]);

  return (
    <AppShell
      profile={profile}
      lowStockCount={badges.lowStockCount}
      pendingRestockCount={badges.pendingRestockCount}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Dashboard Ekspektasi Uang (Owner)
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Ringkasan modal tertanam, potensi omzet dari stok saat ini, dan uang masuk aktual.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/katalog"
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Kelola Katalog
            </Link>
            <Link
              href="/penjualan"
              className="px-3.5 py-2 rounded-xl bg-court-600 hover:bg-court-700 text-white text-xs font-semibold"
            >
              + Catat Penjualan
            </Link>
          </div>
        </div>

        {/* Highlight Banner: Total Ekspektasi Uang */}
        <div className="rounded-2xl bg-gradient-to-br from-court-700 via-court-600 to-emerald-600 dark:from-court-900 dark:via-court-700 dark:to-emerald-800 text-white p-6 shadow-md">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-court-100">
                Total Ekspektasi Uang (Kas Masuk + Piutang + Potensi Jual Sisa Stok)
              </p>
              <p className="text-3xl sm:text-4xl font-extrabold mt-1">
                {formatRupiah(data.totalExpectedMoney)}
              </p>
              <p className="text-xs text-court-100 mt-2">
                Dari {data.totalUnitsInStock} unit stok tersedia + transaksi penjualan tercatat.
              </p>
            </div>
            <div className="bg-white/15 backdrop-blur rounded-xl px-4 py-3 text-sm space-y-1">
              <div className="flex justify-between gap-6">
                <span className="text-court-100">Estimasi Margin Stok:</span>
                <span className="font-bold">{data.expectedStockMarginPct}%</span>
              </div>
              <div className="flex justify-between gap-6">
                <span className="text-court-100">Total Profit Terealisasi:</span>
                <span className="font-bold">
                  {formatRupiah(data.totalRealizedGrossProfit)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <ActiveDeviceSummary
          initialCounts={activeDeviceCounts}
          trackingAvailable={isSupabaseConfigured()}
        />

        {/* Primary KPI Cards: Potensi Stok */}
        <div>
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-3">
            Proyeksi dari Sisa Stok Saat Ini ({data.totalUnitsInStock} unit)
          </h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Modal Tertanam (WAC)
                </span>
                <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                {formatRupiah(data.embeddedCapital)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Total nilai beli barang yang masih ada di stok
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Ekspektasi Omzet Stok
                </span>
                <div className="h-8 w-8 rounded-lg bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-400 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-court-700 dark:text-court-400 mt-2">
                {formatRupiah(data.expectedStockRevenue)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Uang yang diharapkan masuk jika semua stok terjual
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Ekspektasi Profit Stok
                </span>
                <div className="h-8 w-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                  <Coins className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-2">
                {formatRupiah(data.expectedStockProfit)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Selisih harga jual − modal ({data.expectedStockMarginPct}% margin)
              </p>
            </div>
          </div>
        </div>

        {/* Secondary KPI Cards: Penjualan Aktual */}
        <div>
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-3">
            Realisasi Penjualan & Piutang
          </h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Uang Sudah Diterima
                </span>
                <div className="h-8 w-8 rounded-lg bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-400 flex items-center justify-center">
                  <Banknote className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                {formatRupiah(data.totalPaidReceived)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Total pembayaran lunas & DP yang sudah masuk
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Piutang (Belum Lunas)
                </span>
                <div className="h-8 w-8 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-2">
                {formatRupiah(data.totalReceivables)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {data.unpaidSales.length} transaksi masih menunggu pelunasan
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Profit Bersih Terealisasi
                </span>
                <div className="h-8 w-8 rounded-lg bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-400 flex items-center justify-center">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-court-700 dark:text-court-400 mt-2">
                {formatRupiah(data.totalRealizedGrossProfit)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Dari total omzet tertagih {formatRupiah(data.totalSalesBilled)}
              </p>
            </div>
          </div>
        </div>

        {/* Category Breakdown + Alerts */}
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-3">
              Breakdown Ekspektasi per Kategori
            </h3>
            {data.categoryBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                Belum ada stok produk. Impor catatan Notes Anda di menu Katalog.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <th className="py-2 pr-3">Kategori</th>
                      <th className="py-2 px-2 text-right">Stok</th>
                      <th className="py-2 px-2 text-right">Modal</th>
                      <th className="py-2 px-2 text-right">Potensi Jual</th>
                      <th className="py-2 pl-2 text-right">Est. Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.categoryBreakdown.map((cat) => (
                      <tr key={cat.categoryName}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                          {cat.categoryName}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-600 dark:text-slate-300">
                          {cat.units}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-600 dark:text-slate-300">
                          {formatRupiah(cat.embeddedCapital)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-900 dark:text-white">
                          {formatRupiah(cat.expectedRevenue)}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-semibold text-court-700 dark:text-court-400">
                          {formatRupiah(cat.expectedProfit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Stok Menipis / Habis
              </h3>
              <Link
                href="/restock"
                className="text-xs font-semibold text-court-700 dark:text-court-400 hover:underline inline-flex items-center gap-1"
              >
                Restock <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {data.lowStockItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                Semua varian stok masih di atas batas aman.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {data.lowStockItems.slice(0, 10).map((item) => (
                  <div
                    key={item.variantId}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {item.productName}
                        {item.variantName !== "Standard" ? ` - ${item.variantName}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.categoryName}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        item.stockQty === 0
                          ? "bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300"
                          : "bg-amber-200 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200"
                      }`}
                    >
                      Sisa {item.stockQty}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {data.recentSales.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                    Penjualan Terbaru
                  </h4>
                  <Link
                    href="/penjualan"
                    className="text-xs text-court-700 dark:text-court-400 font-semibold hover:underline"
                  >
                    Lihat semua
                  </Link>
                </div>
                {data.recentSales.slice(0, 4).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between text-xs py-1"
                  >
                    <div>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {s.customer_name}
                      </span>
                      <span className="text-slate-400 ml-1.5">
                        {formatDateShort(s.created_at)}
                      </span>
                    </div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatRupiah(s.total_amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
