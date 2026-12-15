"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Wrench,
  Trash2,
  CreditCard,
  Loader2,
  X,
  ShoppingBag,
  CheckCircle2,
  Clock,
} from "lucide-react";
import type { ProductWithVariants, SaleView, UserRole } from "@/types/database";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { createSaleAction, recordSalePaymentAction } from "@/app/actions";

interface SalesClientProps {
  role: UserRole;
  products: ProductWithVariants[];
  initialSales: SaleView[];
}

interface CartItem {
  key: string;
  itemType: "product" | "service";
  variantId: string | null;
  itemName: string;
  maxStock: number;
  qty: number;
  catalogPrice: number;
  unitPrice: number;
}

export function SalesClient({ role, products, initialSales }: SalesClientProps) {
  const router = useRouter();
  const isOwner = role === "owner";

  // Flatten variants for easy selection
  const availableVariants = useMemo(() => {
    const list: Array<{
      variantId: string;
      label: string;
      stockQty: number;
      sellingPrice: number;
    }> = [];
    for (const p of products) {
      for (const v of p.variants) {
        if (v.stock_qty > 0) {
          list.push({
            variantId: v.id,
            label: `${p.name}${v.variant_name !== "Standard" ? ` - ${v.variant_name}` : ""} (Stok: ${v.stock_qty})`,
            stockQty: v.stock_qty,
            sellingPrice: v.selling_price,
          });
        }
      }
    }
    return list;
  }, [products]);

  const [showNewSale, setShowNewSale] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Transfer");
  const [payOption, setPayOption] = useState<"paid" | "partial" | "unpaid">("paid");
  const [dpAmount, setDpAmount] = useState<number>(0);
  const [notes, setNotes] = useState("");
  const [submittingSale, setSubmittingSale] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);

  // Filter sales list
  const [statusFilter, setStatusFilter] = useState<"all" | "receivable" | "paid">("all");

  // Payment modal for DP / Tempo
  const [payingSale, setPayingSale] = useState<SaleView | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState("Transfer");
  const [payNote, setPayNote] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    [cart]
  );

  const filteredSales = useMemo(() => {
    if (statusFilter === "receivable") {
      return initialSales.filter((s) => s.payment_status !== "paid");
    }
    if (statusFilter === "paid") {
      return initialSales.filter((s) => s.payment_status === "paid");
    }
    return initialSales;
  }, [initialSales, statusFilter]);

  const totalReceivables = useMemo(
    () =>
      initialSales.reduce(
        (sum, s) => sum + Math.max(0, s.total_amount - s.paid_amount),
        0
      ),
    [initialSales]
  );

  function addProductToCart() {
    const found = availableVariants.find((v) => v.variantId === selectedVariantId);
    if (!found) return;

    const existingIdx = cart.findIndex(
      (c) => c.itemType === "product" && c.variantId === found.variantId
    );
    if (existingIdx >= 0) {
      const existing = cart[existingIdx];
      if (existing.qty < found.stockQty) {
        const next = [...cart];
        next[existingIdx] = { ...existing, qty: existing.qty + 1 };
        setCart(next);
      }
    } else {
      setCart([
        ...cart,
        {
          key: `prod-${found.variantId}-${Date.now()}`,
          itemType: "product",
          variantId: found.variantId,
          itemName: found.label.replace(/\s*\(Stok:.*\)$/, ""),
          maxStock: found.stockQty,
          qty: 1,
          catalogPrice: found.sellingPrice,
          unitPrice: found.sellingPrice,
        },
      ]);
    }
    setSelectedVariantId("");
  }

  function addServiceToCart() {
    setCart([
      ...cart,
      {
        key: `svc-${Date.now()}`,
        itemType: "service",
        variantId: null,
        itemName: "Jasa Pasang Senar",
        maxStock: 999,
        qty: 1,
        catalogPrice: 50000,
        unitPrice: 50000,
      },
    ]);
  }

  async function handleSubmitSale(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) {
      setSaleError("Tambahkan minimal 1 barang atau jasa");
      return;
    }
    setSaleError(null);
    setSubmittingSale(true);
    try {
      const finalPaid =
        payOption === "paid" ? cartTotal : payOption === "unpaid" ? 0 : dpAmount;

      await createSaleAction({
        customerName: customerName.trim() || "Pelanggan Umum",
        paymentMethod,
        paidAmount: finalPaid,
        notes,
        items: cart.map((c) => ({
          item_type: c.itemType,
          variant_id: c.variantId,
          item_name: c.itemName,
          qty: c.qty,
          unit_price: c.unitPrice,
        })),
      });

      setShowNewSale(false);
      setCart([]);
      setCustomerName("");
      setNotes("");
      setPayOption("paid");
      setDpAmount(0);
      router.refresh();
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Gagal mencatat penjualan");
    } finally {
      setSubmittingSale(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingSale) return;
    setSubmittingPayment(true);
    try {
      await recordSalePaymentAction({
        saleId: payingSale.id,
        amount: payAmount,
        paymentMethod: payMethod,
        note: payNote,
      });
      setPayingSale(null);
      setPayNote("");
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal mencatat pelunasan");
    } finally {
      setSubmittingPayment(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Penjualan & Piutang
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {initialSales.length} transaksi tercatat · Sisa piutang belum lunas:{" "}
            <strong
              className={
                totalReceivables > 0
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-slate-700 dark:text-slate-200"
              }
            >
              {formatRupiah(totalReceivables)}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSaleError(null);
            setShowNewSale(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Catat Penjualan Baru
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2">
        {[
          { id: "all" as const, label: "Semua Transaksi" },
          { id: "receivable" as const, label: "Belum Lunas / DP" },
          { id: "paid" as const, label: "Lunas" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              statusFilter === tab.id
                ? "bg-court-600 text-white border-court-600"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sales List */}
      {filteredSales.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
          <ShoppingBag className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-slate-600 dark:text-slate-300 font-medium">
            Belum ada transaksi penjualan.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Klik <strong>Catat Penjualan Baru</strong> saat ada barang yang laku atau jasa pasang senar.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSales.map((sale) => {
            const remaining = Math.max(0, sale.total_amount - sale.paid_amount);
            const profit = isOwner
              ? sale.items.reduce(
                  (sum, it) =>
                    sum + (it.unit_price - (it.unit_cost_snapshot ?? 0)) * it.qty,
                  0
                )
              : 0;

            return (
              <div
                key={sale.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {sale.customer_name}
                      </span>
                      <span className="text-xs font-mono text-slate-400">
                        {sale.invoice_no}
                      </span>
                      {sale.payment_status === "paid" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-300">
                          <CheckCircle2 className="h-3 w-3" /> Lunas
                        </span>
                      ) : sale.payment_status === "partial" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
                          <Clock className="h-3 w-3" /> DP / Sebagian
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300">
                          <Clock className="h-3 w-3" /> Belum Lunas
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatDateTime(sale.created_at)} · {sale.payment_method} · Dicatat oleh{" "}
                      {sale.creator_name}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {formatRupiah(sale.total_amount)}
                    </p>
                    {remaining > 0 && (
                      <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                        Sisa piutang: {formatRupiah(remaining)}
                      </p>
                    )}
                    {isOwner && (
                      <p className="text-xs font-medium text-court-700 dark:text-court-400">
                        Profit: {formatRupiah(profit)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 space-y-1 text-xs">
                  {sale.items.map((it) => (
                    <div key={it.id} className="flex items-center justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-200">
                        {it.qty}x {it.item_name}
                        {it.item_type === "service" && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                            Jasa
                          </span>
                        )}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {formatRupiah(it.subtotal)}
                      </span>
                    </div>
                  ))}
                  {sale.notes && (
                    <p className="text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-700">
                      Catatan: {sale.notes}
                    </p>
                  )}
                </div>

                {remaining > 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setPayingSale(sale);
                        setPayAmount(remaining);
                        setPayMethod(sale.payment_method);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      Catat Pelunasan ({formatRupiah(remaining)})
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Catat Penjualan Baru */}
      {showNewSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Catat Penjualan Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowNewSale(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {saleError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {saleError}
              </div>
            )}

            <form onSubmit={handleSubmitSale} className="space-y-4">
              {/* Item picker */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tambah Barang atau Jasa
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedVariantId}
                    onChange={(e) => setSelectedVariantId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-sm bg-white dark:bg-slate-900"
                  >
                    <option value="">-- Pilih barang dari stok --</option>
                    {availableVariants.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.label} — {formatRupiah(v.sellingPrice)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addProductToCart}
                    disabled={!selectedVariantId}
                    className="px-4 py-2 rounded-xl bg-court-600 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    + Barang
                  </button>
                  <button
                    type="button"
                    onClick={addServiceToCart}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-xs font-semibold"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    + Jasa
                  </button>
                </div>
              </div>

              {/* Cart Items */}
              {cart.length > 0 && (
                <div className="space-y-2">
                  {cart.map((item, idx) => (
                    <div
                      key={item.key}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 grid grid-cols-12 gap-2 items-center"
                    >
                      <div className="col-span-12 sm:col-span-5">
                        {item.itemType === "service" ? (
                          <input
                            type="text"
                            value={item.itemName}
                            onChange={(e) => {
                              const next = [...cart];
                              next[idx] = { ...item, itemName: e.target.value };
                              setCart(next);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        ) : (
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {item.itemName}
                          </p>
                        )}
                      </div>

                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[10px] text-slate-400">Qty</label>
                        <input
                          type="number"
                          min={1}
                          max={item.maxStock}
                          value={item.qty}
                          onChange={(e) => {
                            const next = [...cart];
                            next[idx] = {
                              ...item,
                              qty: Math.min(item.maxStock, Math.max(1, Number(e.target.value))),
                            };
                            setCart(next);
                          }}
                          className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>

                      <div className="col-span-6 sm:col-span-2">
                        <label className="block text-[10px] text-slate-400">
                          Harga Awal
                        </label>
                        <p className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                          {formatRupiah(item.catalogPrice)}
                        </p>
                      </div>

                      <div className="col-span-6 sm:col-span-2">
                        <label className="block text-[10px] text-slate-400">
                          Harga Realisasi / unit
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={item.unitPrice}
                          onChange={(e) => {
                            const next = [...cart];
                            next[idx] = { ...item, unitPrice: Number(e.target.value) };
                            setCart(next);
                          }}
                          className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                        />
                        {item.unitPrice !== item.catalogPrice && (
                          <p
                            className={`mt-1 text-[10px] ${
                              item.unitPrice > item.catalogPrice
                                ? "text-court-700 dark:text-court-400"
                                : "text-amber-700 dark:text-amber-400"
                            }`}
                          >
                            {item.unitPrice > item.catalogPrice ? "Lebih tinggi" : "Lebih rendah"}{" "}
                            {formatRupiah(Math.abs(item.unitPrice - item.catalogPrice))}
                          </p>
                        )}
                      </div>

                      <div className="col-span-2 sm:col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() => setCart(cart.filter((_, i) => i !== idx))}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Buyer & Payment */}
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Pembeli
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Misal: Pak Budi / Teman Lapangan"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Metode Pembayaran
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                  >
                    <option value="Transfer">Transfer Bank</option>
                    <option value="QRIS">QRIS</option>
                    <option value="Cash">Cash / Tunai</option>
                    <option value="Marketplace">Marketplace</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Status Pembayaran
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "paid" as const, label: "Lunas" },
                    { id: "partial" as const, label: "DP / Sebagian" },
                    { id: "unpaid" as const, label: "Belum Lunas" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPayOption(opt.id)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border ${
                        payOption === opt.id
                          ? "bg-court-50 dark:bg-court-900/50 border-court-600 text-court-700 dark:text-court-300"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {payOption === "partial" && (
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Nominal DP Diterima (Rp)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={cartTotal}
                      required
                      value={dpAmount}
                      onChange={(e) => setDpAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Misal: Tarikan senar 52 lbs / kirim via GoSend"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Tagihan</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white">
                    {formatRupiah(cartTotal)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewSale(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingSale || cart.length === 0}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    {submittingSale && <Loader2 className="h-4 w-4 animate-spin" />}
                    Simpan Transaksi
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pelunasan Piutang */}
      {payingSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white">Catat Pelunasan</h3>
              <button
                type="button"
                onClick={() => setPayingSale(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {payingSale.customer_name} ({payingSale.invoice_no}) · Sisa tagihan:{" "}
              <strong>
                {formatRupiah(payingSale.total_amount - payingSale.paid_amount)}
              </strong>
            </p>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nominal Bayar (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={payingSale.total_amount - payingSale.paid_amount}
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Metode Bayar
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                >
                  <option value="Transfer">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Misal: Pelunasan transfer BCA"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingSale(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-court-600 text-white text-sm font-semibold"
                >
                  {submittingPayment && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Pembayaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
