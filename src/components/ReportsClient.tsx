"use client";

import { useMemo, useState } from "react";
import { BarChart3, Download, FileSpreadsheet, Wallet, ReceiptText, Clock3, TrendingUp } from "lucide-react";
import type { SaleView, UserRole } from "@/types/database";
import { formatDateTime, formatRupiah } from "@/lib/format";

type Range = "7" | "30" | "month" | "all";
const csvCell = (value: string | number) => `"${String(value ?? "").replace(/"/g, '""')}"`;

export function ReportsClient({ role, sales }: { role: UserRole; sales: SaleView[] }) {
  const [range, setRange] = useState<Range>("30");
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const filtered = useMemo(() => {
    if (range === "all") return sales;
    if (range === "month") {
      const [year, month] = selectedMonth.split("-").map(Number);
      return sales.filter((sale) => {
        const date = new Date(sale.created_at);
        return date.getFullYear() === year && date.getMonth() + 1 === month;
      });
    }
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(range));
    return sales.filter((sale) => new Date(sale.created_at) >= cutoff);
  }, [sales, range, selectedMonth]);
  const summary = useMemo(() => {
    const billed = filtered.reduce((sum, sale) => sum + sale.total_amount, 0);
    const received = filtered.reduce((sum, sale) => sum + sale.paid_amount, 0);
    const receivable = filtered.reduce((sum, sale) => sum + Math.max(0, sale.total_amount - sale.paid_amount), 0);
    const profit = role === "owner" ? filtered.reduce((sum, sale) => sum + sale.items.reduce((n, item) => n + item.subtotal - (item.unit_cost_snapshot ?? 0) * item.qty, 0), 0) : null;
    return { billed, received, receivable, profit };
  }, [filtered, role]);
  function exportCsv() {
    const rows = [["Tanggal", "Invoice", "Pelanggan", "Status", "Total", "Dibayar", "Sisa Piutang", ...(role === "owner" ? ["Estimasi Profit"] : [])], ...filtered.map((sale) => [formatDateTime(sale.created_at), sale.invoice_no, sale.customer_name, sale.payment_status === "paid" ? "Lunas" : sale.payment_status === "partial" ? "DP" : "Belum Lunas", sale.total_amount, sale.paid_amount, Math.max(0, sale.total_amount - sale.paid_amount), ...(role === "owner" ? [sale.items.reduce((n, item) => n + item.subtotal - (item.unit_cost_snapshot ?? 0) * item.qty, 0)] : [])])];
    const csv = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a"); link.href = url; link.download = `kasbulan-laporan-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url);
  }
  const cards = [
    { label: "Total Transaksi", value: String(filtered.length), note: "Transaksi dalam periode", icon: ReceiptText },
    { label: "Total Penjualan", value: formatRupiah(summary.billed), note: "Nilai transaksi tercatat", icon: TrendingUp },
    { label: "Uang Diterima", value: formatRupiah(summary.received), note: "Pembayaran yang sudah masuk", icon: Wallet },
    { label: "Sisa Piutang", value: formatRupiah(summary.receivable), note: "Belum diterima", icon: Clock3 },
  ];
  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><div className="mb-2 inline-flex items-center gap-2 rounded-full bg-court-50 px-3 py-1 text-xs font-semibold text-court-700 dark:bg-court-900/30 dark:text-court-300"><BarChart3 className="h-3.5 w-3.5" /> ANALISIS BISNIS</div><h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Laporan Penjualan</h1><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Pantau transaksi, arus pembayaran, dan performa penjualan KasBulan.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-court-600 bg-court-600 p-1 shadow-sm dark:border-court-500 dark:bg-court-700">
          {([{ value: "7", label: "7 hari" }, { value: "30", label: "30 hari" }, { value: "month", label: "Bulan" }, { value: "all", label: "Semua" }] as const).map((item) => (
            <button
              key={item.value}
              onClick={() => setRange(item.value)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                range === item.value
                  ? "bg-white text-court-700 shadow-sm dark:bg-court-950 dark:text-court-200"
                  : "text-white hover:bg-court-500 dark:hover:bg-court-600"
              }`}
            >
              {item.label}
            </button>
          ))}
          {range === "month" && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border-0 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none"
              style={{ color: "#15803d", colorScheme: "light" }}
              aria-label="Pilih bulan laporan"
            />
          )}
        </div>
        <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-xl bg-court-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-court-700"><Download className="h-4 w-4" /> Export CSV</button>
      </div>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card, index) => { const Icon = card.icon; return <div key={card.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500 dark:text-slate-400">{card.label}</p><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${index === 3 ? "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300" : "bg-court-50 text-court-700 dark:bg-court-900/30 dark:text-court-300"}`}><Icon className="h-4 w-4" /></span></div><p className="mt-4 text-xl font-bold tracking-tight text-slate-900 dark:text-white">{card.value}</p><p className="mt-1 text-xs text-slate-400">{card.note}</p></div>; })}</div>
    {role === "owner" && <div className="rounded-2xl bg-gradient-to-br from-court-700 via-court-600 to-emerald-600 p-5 text-white shadow-md dark:from-court-900 dark:via-court-700 dark:to-emerald-800"><div className="flex items-center gap-2 text-sm font-semibold text-court-100"><TrendingUp className="h-4 w-4" /> Estimasi Profit Kotor</div><p className="mt-2 text-2xl font-bold text-white">{formatRupiah(summary.profit ?? 0)}</p><p className="mt-1 text-xs text-court-100">Dihitung dari snapshot modal produk saat transaksi. Belum memperhitungkan biaya operasional.</p></div>}
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-slate-900 dark:text-white">Rincian Transaksi</h2><p className="mt-0.5 text-xs text-slate-500">Menampilkan {filtered.length} transaksi dari data terbaru yang tersedia.</p></div><span className="inline-flex items-center gap-1.5 text-xs text-slate-400"><FileSpreadsheet className="h-3.5 w-3.5" /> CSV siap diunduh</span></div>
      {filtered.length === 0 ? <div className="px-5 py-16 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800"><ReceiptText className="h-5 w-5" /></div><p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Belum ada transaksi pada periode ini</p><p className="mt-1 text-xs text-slate-400">Coba pilih periode yang lebih panjang.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400"><tr><th className="px-5 py-3 font-semibold">Transaksi</th><th className="px-5 py-3 font-semibold">Pelanggan</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Total</th><th className="px-5 py-3 text-right font-semibold">Dibayar</th><th className="px-5 py-3 text-right font-semibold">Sisa</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">{filtered.map((sale) => <tr key={sale.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"><td className="px-5 py-4"><p className="font-semibold text-slate-800 dark:text-slate-100">{sale.invoice_no}</p><p className="mt-0.5 text-xs text-slate-400">{formatDateTime(sale.created_at)}</p></td><td className="px-5 py-4 text-slate-600 dark:text-slate-300">{sale.customer_name}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${sale.payment_status === "paid" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : sale.payment_status === "partial" ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" : "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"}`}>{sale.payment_status === "paid" ? "Lunas" : sale.payment_status === "partial" ? "DP" : "Belum Lunas"}</span></td><td className="px-5 py-4 text-right font-semibold text-slate-800 dark:text-slate-100">{formatRupiah(sale.total_amount)}</td><td className="px-5 py-4 text-right text-slate-600 dark:text-slate-300">{formatRupiah(sale.paid_amount)}</td><td className="px-5 py-4 text-right font-semibold text-amber-700 dark:text-amber-300">{formatRupiah(Math.max(0, sale.total_amount - sale.paid_amount))}</td></tr>)}</tbody></table></div>}
    </section><p className="text-xs leading-relaxed text-slate-400">Catatan: laporan mengambil maksimal 150 transaksi terbaru dari database. Untuk periode semua, hasil tetap mengikuti batas data tersebut.</p>
  </div>;
}
