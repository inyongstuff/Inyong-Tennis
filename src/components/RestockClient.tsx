"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  PackagePlus,
  History,
  ClipboardCheck,
  Check,
  X,
  Loader2,
  Clock,
  CheckCircle2,
  Ban,
} from "lucide-react";
import type {
  Brand,
  Category,
  ProductWithVariants,
  RestockRequestView,
  StockMovementView,
  UserRole,
} from "@/types/database";
import {
  calculateWeightedAverageCost,
  formatDateTime,
  formatRupiah,
} from "@/lib/format";
import {
  adjustStockAction,
  adminRequestRestockAction,
  cancelRestockRequestAction,
  ownerConfirmRestockAction,
  ownerDirectRestockAction,
  saveProductWithVariantsAction,
} from "@/app/actions";

interface RestockClientProps {
  role: UserRole;
  categories: Category[];
  brands: Brand[];
  products: ProductWithVariants[];
  requests: RestockRequestView[];
  movements: StockMovementView[];
}

export function RestockClient({
  role,
  categories,
  brands,
  products,
  requests,
  movements,
}: RestockClientProps) {
  const router = useRouter();
  const isOwner = role === "owner";

  const [activeTab, setActiveTab] = useState<"restock" | "opname" | "audit">("restock");

  const variantOptions = useMemo(() => {
    const list: Array<{
      id: string;
      label: string;
      stockQty: number;
      avgCost: number;
      condition: "brand_new" | "preloved";
    }> = [];
    for (const p of products) {
      for (const v of p.variants) {
        list.push({
          id: v.id,
          label: `${p.name}${v.variant_name !== "Standard" ? ` - ${v.variant_name}` : ""} · ${v.condition === "preloved" ? "Preloved" : "Brand New"} (Stok: ${v.stock_qty})`,
          stockQty: v.stock_qty,
          avgCost: v.avg_cost_price ?? 0,
          condition: v.condition,
        });
      }
    }
    return list;
  }, [products]);

  // Restock form state
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [restockQty, setRestockQty] = useState(1);
  const [restockCondition, setRestockCondition] = useState<
    "brand_new" | "preloved"
  >("brand_new");
  const [unitCost, setUnitCost] = useState(0);
  const [supplierName, setSupplierName] = useState("");
  const [restockNote, setRestockNote] = useState("");
  const [submittingRestock, setSubmittingRestock] = useState(false);

  // Add product / variant modal (Owner)
  const [showProductModal, setShowProductModal] = useState(false);
  const [productMode, setProductMode] = useState<"new" | "existing">("new");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [newProductName, setNewProductName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [variantName, setVariantName] = useState("Standard");
  const [variantStock, setVariantStock] = useState(1);
  const [variantMinStock, setVariantMinStock] = useState(1);
  const [variantCost, setVariantCost] = useState(0);
  const [variantSellingPrice, setVariantSellingPrice] = useState(0);
  const [variantCondition, setVariantCondition] = useState<
    "brand_new" | "preloved"
  >("brand_new");
  const [savingProduct, setSavingProduct] = useState(false);
  const [productFormError, setProductFormError] = useState<string | null>(null);

  // Confirm pending restock modal (Owner)
  const [confirmingReq, setConfirmingReq] = useState<RestockRequestView | null>(null);
  const [pendingCosts, setPendingCosts] = useState<Record<string, number>>({});
  const [confirmingLoading, setConfirmingLoading] = useState(false);

  // Opname state
  const [opnameVariantId, setOpnameVariantId] = useState("");
  const [opnameNewQty, setOpnameNewQty] = useState(0);
  const [opnameNote, setOpnameNote] = useState("");
  const [submittingOpname, setSubmittingOpname] = useState(false);

  const selectedVariantInfo = variantOptions.find((v) => v.id === selectedVariantId);
  const opnameVariantInfo = variantOptions.find((v) => v.id === opnameVariantId);

  const previewNewWac = useMemo(() => {
    if (!selectedVariantInfo || !isOwner) return null;
    return calculateWeightedAverageCost(
      selectedVariantInfo.stockQty,
      selectedVariantInfo.avgCost,
      restockQty,
      unitCost
    );
  }, [selectedVariantInfo, isOwner, restockQty, unitCost]);

  async function handleSubmitRestock(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedVariantId) return;
    setSubmittingRestock(true);
    try {
      if (isOwner) {
        await ownerDirectRestockAction({
          supplierName,
          notes: restockNote,
          items: [
            {
              variant_id: selectedVariantId,
              qty: restockQty,
              unit_cost: unitCost,
              condition: restockCondition,
            },
          ],
        });
      } else {
        await adminRequestRestockAction({
          supplierName,
          notes: restockNote,
          items: [
            {
              variant_id: selectedVariantId,
              qty: restockQty,
              condition: restockCondition,
            },
          ],
        });
      }

      setSelectedVariantId("");
      setRestockQty(1);
      setRestockCondition("brand_new");
      setUnitCost(0);
      setSupplierName("");
      setRestockNote("");
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal memproses restock");
    } finally {
      setSubmittingRestock(false);
    }
  }

  function openProductModal() {
    setProductMode("new");
    setSelectedProductId("");
    setNewProductName("");
    setCategoryId(categories[0]?.id ?? "");
    setBrandId(brands[0]?.id ?? "");
    setVariantName("Standard");
    setVariantStock(1);
    setVariantMinStock(1);
    setVariantCost(0);
    setVariantSellingPrice(0);
    setVariantCondition("brand_new");
    setProductFormError(null);
    setShowProductModal(true);
  }

  async function handleSaveProductVariant(e: React.FormEvent) {
    e.preventDefault();
    setProductFormError(null);
    setSavingProduct(true);

    try {
      const existingProduct = products.find((p) => p.id === selectedProductId);
      if (productMode === "existing" && !existingProduct) {
        throw new Error("Pilih produk yang akan ditambahkan variannya");
      }

      const cleanVariantName = variantName.trim() || "Standard";
      if (
        existingProduct?.variants.some(
          (v) => v.variant_name.toLowerCase() === cleanVariantName.toLowerCase()
        )
      ) {
        throw new Error(`Varian "${cleanVariantName}" sudah ada pada produk ini`);
      }

      await saveProductWithVariantsAction({
        productId: productMode === "existing" ? existingProduct?.id : undefined,
        name: productMode === "existing" ? existingProduct?.name ?? "" : newProductName,
        categoryId:
          productMode === "existing"
            ? existingProduct?.category_id ?? null
            : categoryId || null,
        brandId:
          productMode === "existing" ? existingProduct?.brand_id ?? null : brandId || null,
        description:
          productMode === "existing" ? existingProduct?.description ?? "" : "",
        variants: [
          {
            variantName: cleanVariantName,
            stockQty: variantStock,
            minStockThreshold: variantMinStock,
            sellingPrice: variantSellingPrice,
            avgCostPrice: variantCost,
            condition: variantCondition,
          },
        ],
      });

      setShowProductModal(false);
      router.refresh();
    } catch (err) {
      setProductFormError(
        err instanceof Error ? err.message : "Gagal menyimpan produk atau varian"
      );
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleConfirmPending(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmingReq) return;
    setConfirmingLoading(true);
    try {
      await ownerConfirmRestockAction({
        restockId: confirmingReq.id,
        itemCosts: confirmingReq.items.map((it) => ({
          restock_item_id: it.id,
          unit_cost: pendingCosts[it.id] ?? 0,
        })),
      });
      setConfirmingReq(null);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal mengkonfirmasi restock");
    } finally {
      setConfirmingLoading(false);
    }
  }

  async function handleCancelPending(restockId: string) {
    if (!confirm("Batalkan pengajuan restock ini?")) return;
    try {
      await cancelRestockRequestAction(restockId);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal membatalkan");
    }
  }

  async function handleOpnameSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!opnameVariantId) return;
    setSubmittingOpname(true);
    try {
      await adjustStockAction({
        variantId: opnameVariantId,
        newQty: opnameNewQty,
        note: opnameNote || "Koreksi stok opname",
      });
      setOpnameVariantId("");
      setOpnameNote("");
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal koreksi stok");
    } finally {
      setSubmittingOpname(false);
    }
  }

  const pendingRequests = requests.filter((r) => r.status === "pending_cost");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Restock, Opname & Audit Log
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isOwner
            ? "Catat stok masuk beserta harga modal (otomatis hitung WAC) dan pantau seluruh mutasi stok."
            : "Ajukan barang masuk untuk dikonfirmasi harga modalnya oleh Owner, atau catat koreksi opname."}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("restock")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border ${
            activeTab === "restock"
              ? "bg-court-600 text-white border-court-600"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
          }`}
        >
          <PackagePlus className="h-4 w-4" />
          Stok Masuk / Restock
          {isOwner && pendingRequests.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[10px] font-bold">
              {pendingRequests.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("opname")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border ${
            activeTab === "opname"
              ? "bg-court-600 text-white border-court-600"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
          }`}
        >
          <ClipboardCheck className="h-4 w-4" />
          Koreksi Stok Opname
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border ${
            activeTab === "audit"
              ? "bg-court-600 text-white border-court-600"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
          }`}
        >
          <History className="h-4 w-4" />
          Audit Log Mutasi
        </button>
      </div>

      {activeTab === "restock" && (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Form Restock */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm h-fit">
            <h2 className="font-bold text-slate-900 dark:text-white mb-1">
              {isOwner ? "Restock Langsung (Owner)" : "Ajukan Barang Masuk (Admin)"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {isOwner
                ? "Stok langsung bertambah & harga modal rata-rata (WAC) terhitung otomatis."
                : "Pengajuan akan menunggu konfirmasi harga modal dari Owner sebelum stok bertambah."}
            </p>

            <form onSubmit={handleSubmitRestock} className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pilih Produk & Varian
                  </label>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={openProductModal}
                      className="text-xs font-semibold text-court-700 dark:text-court-400 hover:underline"
                    >
                      + Tambah Produk / Varian
                    </button>
                  )}
                </div>
                <select
                  required
                  value={selectedVariantId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedVariantId(id);
                    const found = variantOptions.find((v) => v.id === id);
                    if (found && isOwner) {
                      setUnitCost(found.avgCost);
                    }
                    if (found) setRestockCondition(found.condition);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                >
                  <option value="">-- Pilih barang --</option>
                  {variantOptions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Qty Masuk
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={restockQty}
                    onChange={(e) => setRestockQty(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kondisi Barang
                  </label>
                  <select
                    required
                    value={restockCondition}
                    onChange={(e) =>
                      setRestockCondition(
                        e.target.value as "brand_new" | "preloved"
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                  >
                    <option value="brand_new">Brand New</option>
                    <option value="preloved">Preloved</option>
                  </select>
                </div>

                {isOwner && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Harga Modal Baru / unit (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={unitCost}
                      onChange={(e) => setUnitCost(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                )}
              </div>

              {isOwner && selectedVariantInfo && previewNewWac !== null && (
                <div className="p-3 rounded-xl bg-court-50 dark:bg-court-950/50 border border-court-100 dark:border-court-900 text-xs space-y-1">
                  <p className="text-slate-700 dark:text-slate-300">
                    Modal rata-rata lama:{" "}
                    <strong>{formatRupiah(selectedVariantInfo.avgCost)}</strong> (
                    {selectedVariantInfo.stockQty} unit)
                  </p>
                  <p className="text-court-800 dark:text-court-300 font-semibold">
                    Estimasi Modal WAC baru: {formatRupiah(previewNewWac)} (
                    {selectedVariantInfo.stockQty + restockQty} unit)
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Supplier / Sumber (Opsional)
                </label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Misal: Distributor Wilson / Import SG"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="Misal: Batch pengiriman Desember"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submittingRestock || !selectedVariantId}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {submittingRestock && <Loader2 className="h-4 w-4 animate-spin" />}
                {isOwner ? "Simpan Restock & Hitung WAC" : "Kirim Pengajuan Restock"}
              </button>
            </form>
          </div>

          {/* List Restock Requests */}
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-bold text-slate-900 dark:text-white">
              Riwayat & Pengajuan Restock
            </h2>
            {requests.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada riwayat restock.
              </div>
            ) : (
              requests.map((req) => (
                <div
                  key={req.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {req.supplier_name || "Restock Barang"}
                        </span>
                        {req.status === "pending_cost" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
                            <Clock className="h-3 w-3" /> Menunggu Modal Owner
                          </span>
                        ) : req.status === "completed" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-300">
                            <CheckCircle2 className="h-3 w-3" /> Selesai
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            <Ban className="h-3 w-3" /> Dibatalkan
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Oleh {req.requester_name} · {formatDateTime(req.created_at)}
                      </p>
                    </div>

                    {isOwner && req.status === "pending_cost" && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const init: Record<string, number> = {};
                            for (const it of req.items) init[it.id] = 0;
                            setPendingCosts(init);
                            setConfirmingReq(req);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-court-600 text-white text-xs font-semibold hover:bg-court-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Isi Modal & Konfirmasi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelPending(req.id)}
                          className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          title="Batalkan"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 space-y-1 text-xs">
                    {req.items.map((it) => (
                      <div key={it.id} className="flex justify-between">
                        <span className="text-slate-700 dark:text-slate-200">
                          +{it.qty}x {it.product_name}
                          {it.variant_name !== "Standard" ? ` - ${it.variant_name}` : ""}
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-semibold">
                            {it.condition === "preloved" ? "Preloved" : "Brand New"}
                          </span>
                        </span>
                        {isOwner && it.unit_cost !== undefined && (
                          <span className="font-medium text-slate-800 dark:text-slate-100">
                            @ {formatRupiah(it.unit_cost)} ({formatRupiah(it.total_cost)})
                          </span>
                        )}
                      </div>
                    ))}
                    {req.notes && (
                      <p className="text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-700">
                        Catatan: {req.notes}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === "opname" && (
        <div className="max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">Koreksi Stok Opname</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sesuaikan jumlah stok aktual jika ada selisih hitungan fisik, barang rusak, atau bonus.
            </p>
          </div>

          <form onSubmit={handleOpnameSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Pilih Varian Barang
              </label>
              <select
                required
                value={opnameVariantId}
                onChange={(e) => {
                  const id = e.target.value;
                  setOpnameVariantId(id);
                  const found = variantOptions.find((v) => v.id === id);
                  if (found) setOpnameNewQty(found.stockQty);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
              >
                <option value="">-- Pilih barang --</option>
                {variantOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            {opnameVariantInfo && (
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Stok Tercatat
                  </p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">
                    {opnameVariantInfo.stockQty} unit
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stok Fisik Aktual
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={opnameNewQty}
                    onChange={(e) => setOpnameNewQty(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Alasan Koreksi
              </label>
              <input
                type="text"
                required
                value={opnameNote}
                onChange={(e) => setOpnameNote(e.target.value)}
                placeholder="Misal: Hitung fisik opname akhir pekan"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submittingOpname || !opnameVariantId}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submittingOpname && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Koreksi Stok
            </button>
          </form>
        </div>
      )}

      {activeTab === "audit" && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3 text-left">Waktu</th>
                  <th className="px-4 py-3 text-left">Barang</th>
                  <th className="px-4 py-3 text-left">Tipe</th>
                  <th className="px-4 py-3 text-right">Perubahan</th>
                  <th className="px-4 py-3 text-right">Stok</th>
                  <th className="px-4 py-3 text-left">Catatan</th>
                  <th className="px-4 py-3 text-left">Oleh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                    >
                      Belum ada mutasi stok tercatat.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 dark:text-slate-400">
                        {formatDateTime(m.created_at)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                        {m.product_name}
                        {m.variant_name !== "Standard" ? ` - ${m.variant_name}` : ""}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium capitalize">
                          {m.movement_type.replace("_", " ")}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-bold ${
                          m.qty_change > 0
                            ? "text-court-700 dark:text-court-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {m.qty_change > 0 ? `+${m.qty_change}` : m.qty_change}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">
                        {m.stock_before} → <strong>{m.stock_after}</strong>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                        {m.note ?? "-"}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                        {m.actor_name}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Owner Confirm Pending Restock */}
      {confirmingReq && isOwner && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white">
                Konfirmasi Harga Modal Restock
              </h3>
              <button
                type="button"
                onClick={() => setConfirmingReq(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Diajukan oleh <strong>{confirmingReq.requester_name}</strong> ·{" "}
              {confirmingReq.supplier_name || "Tanpa supplier"}
            </p>
            <form onSubmit={handleConfirmPending} className="space-y-3">
              {confirmingReq.items.map((it) => (
                <div
                  key={it.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    +{it.qty}x {it.product_name}
                    {it.variant_name !== "Standard" ? ` - ${it.variant_name}` : ""}
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px]">
                      {it.condition === "preloved" ? "Preloved" : "Brand New"}
                    </span>
                  </p>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-300">
                    Harga Modal per Unit (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pendingCosts[it.id] ?? 0}
                    onChange={(e) =>
                      setPendingCosts({
                        ...pendingCosts,
                        [it.id]: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-sm bg-white dark:bg-slate-900"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmingReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={confirmingLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-court-600 text-white text-sm font-semibold"
                >
                  {confirmingLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Konfirmasi & Tambah Stok
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showProductModal && isOwner && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white">
                  Tambah Produk / Varian
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Data baru akan langsung tersedia pada pilihan restock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {productFormError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {productFormError}
              </div>
            )}

            <form onSubmit={handleSaveProductVariant} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setProductMode("new")}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                    productMode === "new"
                      ? "bg-court-600 text-white border-court-600"
                      : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Produk Baru
                </button>
                <button
                  type="button"
                  onClick={() => setProductMode("existing")}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                    productMode === "existing"
                      ? "bg-court-600 text-white border-court-600"
                      : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Varian Produk Lama
                </button>
              </div>

              {productMode === "new" ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nama Produk
                    </label>
                    <input
                      type="text"
                      required
                      value={newProductName}
                      onChange={(e) => setNewProductName(e.target.value)}
                      placeholder="Contoh: Raket Wilson Blade 98"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Kategori
                      </label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                      >
                        <option value="">-- Tanpa kategori --</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Brand
                      </label>
                      <select
                        value={brandId}
                        onChange={(e) => setBrandId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                      >
                        <option value="">-- Tanpa brand --</option>
                        {brands.map((brand) => (
                          <option key={brand.id} value={brand.id}>
                            {brand.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pilih Produk
                  </label>
                  <select
                    required
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                  >
                    <option value="">-- Pilih produk --</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Detail Varian Baru
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nama Varian
                  </label>
                  <input
                    type="text"
                    required
                    value={variantName}
                    onChange={(e) => setVariantName(e.target.value)}
                    placeholder="Standard / Size 42 / Grip G2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Kondisi Barang
                  </label>
                  <select
                    required
                    value={variantCondition}
                    onChange={(e) =>
                      setVariantCondition(
                        e.target.value as "brand_new" | "preloved"
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                  >
                    <option value="brand_new">Brand New</option>
                    <option value="preloved">Preloved</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Stok Awal
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={variantStock}
                      onChange={(e) => setVariantStock(Math.max(0, Number(e.target.value)))}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Min. Alert
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={variantMinStock}
                      onChange={(e) =>
                        setVariantMinStock(Math.max(0, Number(e.target.value)))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Modal (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={variantCost}
                      onChange={(e) => setVariantCost(Math.max(0, Number(e.target.value)))}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Jual (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={variantSellingPrice}
                      onChange={(e) =>
                        setVariantSellingPrice(Math.max(0, Number(e.target.value)))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-court-600 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {savingProduct && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
