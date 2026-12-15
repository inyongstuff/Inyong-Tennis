"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  FileText,
  AlertTriangle,
  Edit3,
  Trash2,
  X,
  Check,
  Loader2,
  Sparkles,
  Copy,
  Download,
} from "lucide-react";
import type { Brand, Category, ProductWithVariants, UserRole } from "@/types/database";
import { calculateMarginPercent, formatRupiah } from "@/lib/format";
import { parseStockNotes, type ParsedNoteRow } from "@/lib/notes-parser";
import {
  archiveProductAction,
  createBrandAction,
  createCategoryAction,
  importNotesBatchAction,
  saveProductWithVariantsAction,
} from "@/app/actions";

interface CatalogClientProps {
  role: UserRole;
  initialCategories: Category[];
  initialBrands: Brand[];
  initialProducts: ProductWithVariants[];
}

interface VariantDraft {
  id?: string;
  variantName: string;
  sku: string;
  stockQty: number;
  minStockThreshold: number;
  sellingPrice: number;
  avgCostPrice: number;
  condition: "brand_new" | "preloved";
}

function buildPriceListText(products: ProductWithVariants[]): {
  text: string;
  itemCount: number;
} {
  const lines = [
    "KasBulan Tennis",
    "PRICE LIST - BARANG TERSEDIA",
    "",
  ];
  let itemCount = 0;

  const categoryOrder = ["raket", "sepatu", "bola", "tas", "tablet", "laptop"];
  const availableItems = products.flatMap((product) =>
    product.variants
      .filter((variant) => variant.stock_qty > 0)
      .map((variant) => ({
        product,
        variant,
        categoryName: product.category?.name ?? "",
        displayName: `${product.brand?.name ?? ""} ${product.name} ${
          variant.variant_name !== "Standard" ? variant.variant_name : ""
        }`.trim(),
        categoryRank:
          categoryOrder.indexOf(product.category?.name?.trim().toLowerCase() ?? "") >= 0
            ? categoryOrder.indexOf(
                product.category?.name?.trim().toLowerCase() ?? ""
              )
            : categoryOrder.length,
      }))
  );

  availableItems.sort((a, b) => {
    if (a.categoryRank !== b.categoryRank) {
      return a.categoryRank - b.categoryRank;
    }
    const categoryCompare = a.categoryName.localeCompare(b.categoryName, "id-ID");
    if (categoryCompare !== 0) return categoryCompare;
    return a.displayName.localeCompare(b.displayName, "id-ID");
  });

  for (const { product, variant } of availableItems) {
    itemCount += 1;
    const brandName = product.brand?.name ? `${product.brand.name} ` : "";
    const variantName =
      variant.variant_name !== "Standard" ? ` - ${variant.variant_name}` : "";
    const condition =
      variant.condition === "preloved" ? "Preloved" : "Brand New";

    lines.push(
      `- ${brandName}${product.name}${variantName} [${condition}] | Stok: ${variant.stock_qty} | ${formatRupiah(variant.selling_price)}`
    );
  }

  if (itemCount === 0) {
    lines.push("Belum ada barang dengan stok tersedia.");
  }

  lines.push(
    "",
    "Harga dapat berubah. Hubungi kami untuk konfirmasi stok.",
    "KasBulan Tennis"
  );

  return { text: lines.join("\n"), itemCount };
}

const SAMPLE_NOTES_TEXT = `Stock Opname
- Wilson Blade 98 V10 4000 (3400)
- Wilson Pro Staff V15 3800 (3200)
- Yonex Vcore 100 2026 3500 (3100)
- Yonex Vcore 98L 2026 3500 (3050)
- Yonex Ezone 98 Blast Blue 3500 (2650)
- Yonex Vcore 98L 2026 4300 (3750)
- Sepatu Nike GP size 42 2500 (1800)
- Sepatu Nike GP size 42 2500 (1400)
- Sepatu Asics Res X 43.5 1500 (1300)
- Tas Wilson RF01 1000 (600)`;

export function CatalogClient({
  role,
  initialCategories,
  initialBrands,
  initialProducts,
}: CatalogClientProps) {
  const router = useRouter();
  const isOwner = role === "owner";

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedBrand, setSelectedBrand] = useState<string>("all");
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Add/Edit Product Modal
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | undefined>(undefined);
  const [productName, setProductName] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [brandId, setBrandId] = useState<string>("");
  const [description, setDescription] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newBrandName, setNewBrandName] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Notes Importer Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [notesInput, setNotesInput] = useState("");
  const [priceMultiplier, setPriceMultiplier] = useState<number>(1000);
  const [parsedRows, setParsedRows] = useState<ParsedNoteRow[]>([]);
  const [skippedLines, setSkippedLines] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  // Price list export
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportText, setExportText] = useState("");
  const [exportItemCount, setExportItemCount] = useState(0);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialProducts
      .map((p) => {
        if (selectedCategory !== "all" && p.category_id !== selectedCategory) return null;
        if (selectedBrand !== "all" && p.brand_id !== selectedBrand) return null;

        const matchingVariants = p.variants.filter((v) => {
          if (onlyLowStock && v.stock_qty > v.min_stock_threshold) return false;
          if (!q) return true;
          return (
            p.name.toLowerCase().includes(q) ||
            v.variant_name.toLowerCase().includes(q) ||
            (v.sku ?? "").toLowerCase().includes(q) ||
            (p.brand?.name ?? "").toLowerCase().includes(q)
          );
        });

        if (matchingVariants.length === 0) return null;
        matchingVariants.sort((a, b) => {
          const availabilityDifference =
            Number(b.stock_qty > 0) - Number(a.stock_qty > 0);
          if (availabilityDifference !== 0) return availabilityDifference;
          return a.variant_name.localeCompare(b.variant_name, "id-ID");
        });
        return { ...p, variants: matchingVariants };
      })
      .filter((p): p is ProductWithVariants => p !== null)
      .sort((a, b) => {
        const aAvailable = a.variants.some((variant) => variant.stock_qty > 0);
        const bAvailable = b.variants.some((variant) => variant.stock_qty > 0);
        const availabilityDifference =
          Number(bAvailable) - Number(aAvailable);
        if (availabilityDifference !== 0) return availabilityDifference;
        return a.name.localeCompare(b.name, "id-ID");
      });
  }, [initialProducts, search, selectedCategory, selectedBrand, onlyLowStock]);

  const summaryStats = useMemo(() => {
    let totalVariants = 0;
    let totalUnits = 0;
    let lowCount = 0;
    for (const p of initialProducts) {
      for (const v of p.variants) {
        totalVariants += 1;
        totalUnits += v.stock_qty;
        if (v.stock_qty <= v.min_stock_threshold) lowCount += 1;
      }
    }
    return { totalVariants, totalUnits, lowCount };
  }, [initialProducts]);

  function openCreateModal() {
    setEditingProductId(undefined);
    setProductName("");
    setCategoryId(initialCategories[0]?.id ?? "");
    setBrandId(initialBrands[0]?.id ?? "");
    setDescription("");
    setVariants([
      {
        variantName: "Standard",
        sku: "",
        stockQty: 1,
        minStockThreshold: 1,
        sellingPrice: 0,
        avgCostPrice: 0,
        condition: "brand_new",
      },
    ]);
    setFormError(null);
    setShowProductModal(true);
  }

  function openEditModal(product: ProductWithVariants) {
    setEditingProductId(product.id);
    setProductName(product.name);
    setCategoryId(product.category_id ?? "");
    setBrandId(product.brand_id ?? "");
    setDescription(product.description ?? "");
    setVariants(
      product.variants.map((v) => ({
        id: v.id,
        variantName: v.variant_name,
        sku: v.sku ?? "",
        stockQty: v.stock_qty,
        minStockThreshold: v.min_stock_threshold,
        sellingPrice: v.selling_price,
        avgCostPrice: v.avg_cost_price ?? 0,
        condition: v.condition,
      }))
    );
    setFormError(null);
    setShowProductModal(true);
  }

  async function handleAddQuickCategory() {
    if (!newCategoryName.trim()) return;
    try {
      await createCategoryAction(newCategoryName);
      setNewCategoryName("");
      router.refresh();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Gagal tambah kategori");
    }
  }

  async function handleAddQuickBrand() {
    if (!newBrandName.trim()) return;
    try {
      await createBrandAction(newBrandName);
      setNewBrandName("");
      router.refresh();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Gagal tambah brand");
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSavingProduct(true);
    try {
      await saveProductWithVariantsAction({
        productId: editingProductId,
        name: productName,
        categoryId: categoryId || null,
        brandId: brandId || null,
        description,
        variants,
      });
      setShowProductModal(false);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan produk");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleArchiveProduct(productId: string, name: string) {
    if (!confirm(`Arsipkan produk "${name}" beserta seluruh variannya?`)) return;
    try {
      await archiveProductAction(productId);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal mengarsipkan produk");
    }
  }

  function handleParseNotes(textValue: string, mult: number) {
    setNotesInput(textValue);
    setPriceMultiplier(mult);
    const res = parseStockNotes(textValue, { priceMultiplier: mult });
    setParsedRows(res.items);
    setSkippedLines(res.skippedLines);
    setImportMessage(null);
  }

  async function handleConfirmImport() {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setImportMessage(null);
    try {
      const res = await importNotesBatchAction(parsedRows);
      setImportMessage(`Berhasil mengimpor ${res.importedCount} varian ke katalog!`);
      setTimeout(() => {
        setShowImportModal(false);
        setNotesInput("");
        setParsedRows([]);
        router.refresh();
      }, 900);
    } catch (err) {
      setImportMessage(
        `Gagal import: ${err instanceof Error ? err.message : "Kesalahan server"}`
      );
    } finally {
      setImporting(false);
    }

  }

  function openExportModal() {
    const result = buildPriceListText(initialProducts);
    setExportText(result.text);
    setExportItemCount(result.itemCount);
    setExportMessage(null);
    setShowExportModal(true);
  }

  async function handleCopyPriceList() {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(exportText);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = exportText;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (!copied) throw new Error("Clipboard tidak tersedia");
      }
      setExportMessage("Price list berhasil disalin. Tempelkan ke Notes.");
    } catch (err) {
      setExportMessage(
        err instanceof Error
          ? `Gagal menyalin: ${err.message}`
          : "Gagal menyalin price list"
      );
    }
  }

  function handleDownloadPriceList() {
    try {
      const blob = new Blob([exportText], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const date = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `kasbulan-price-list-${date}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportMessage("File price list berhasil diunduh.");
    } catch (err) {
      setExportMessage(
        err instanceof Error
          ? `Gagal mengunduh: ${err.message}`
          : "Gagal mengunduh price list"
      );
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Katalog & Stok Barang
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {summaryStats.totalVariants} varian aktif · Total {summaryStats.totalUnits} unit di
            stok
            {summaryStats.lowCount > 0 && (
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                {" "}
                · {summaryStats.lowCount} stok menipis
              </span>
            )}

          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openExportModal}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold transition-colors"
          >
            <Download className="h-4 w-4 text-court-600 dark:text-court-400" />
            Export Notes
          </button>
          {isOwner && (
            <>
            <button
              type="button"
              onClick={() => {
                setImportMessage(null);
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold transition-colors"
            >
              <FileText className="h-4 w-4 text-court-600 dark:text-court-400" />
              Import Notes
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              Tambah Produk
            </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari raket, sepatu, size, brand, atau SKU..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-court-500"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
        >
          <option value="all">Semua Kategori</option>
          {initialCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={selectedBrand}
          onChange={(e) => setSelectedBrand(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
        >
          <option value="all">Semua Brand</option>
          {initialBrands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setOnlyLowStock(!onlyLowStock)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${
            onlyLowStock
              ? "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300"
              : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          Stok Menipis
        </button>
      </div>

      {/* Product List */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <p className="text-slate-600 dark:text-slate-300 font-medium">
            Belum ada produk yang sesuai filter.
          </p>
          {isOwner && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Klik <strong>Import Notes</strong> untuk langsung memasukkan daftar dari Notes Anda, atau{" "}
              <strong>Tambah Produk</strong> secara manual.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProducts.map((product) => (
            <div
              key={product.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
            >
              <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white">{product.name}</h3>
                  {product.category && (
                    <span className="px-2 py-0.5 text-xs font-medium rounded-md bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {product.category.name}
                    </span>
                  )}
                  {product.brand && (
                    <span className="px-2 py-0.5 text-xs font-medium rounded-md bg-court-50 dark:bg-court-900/50 text-court-700 dark:text-court-300 border border-court-100 dark:border-court-800">
                      {product.brand.name}
                    </span>
                  )}
                </div>

                {isOwner && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(product)}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-court-700 dark:hover:text-court-300 hover:bg-court-50 dark:hover:bg-court-950/50"
                      title="Edit Produk & Varian"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchiveProduct(product.id, product.name)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      title="Arsipkan Produk"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <th className="px-4 py-2.5">Varian</th>
                      <th className="px-4 py-2.5">Stok</th>
                      <th className="px-4 py-2.5">Harga Jual</th>
                      {isOwner && (
                        <>
                          <th className="px-4 py-2.5">Modal (WAC)</th>
                          <th className="px-4 py-2.5">Est. Untung / Unit</th>
                          <th className="px-4 py-2.5">Nilai Jual Stok</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {product.variants.map((v) => {
                      const isOut = v.stock_qty === 0;
                      const isLow = v.stock_qty > 0 && v.stock_qty <= v.min_stock_threshold;
                      const cost = v.avg_cost_price ?? 0;
                      const profitPerUnit = v.selling_price - cost;
                      const margin = calculateMarginPercent(v.selling_price, cost);

                      return (
                        <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                            {v.variant_name}
                            <span className="ml-2 inline-flex px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              {v.condition === "preloved" ? "Preloved" : "Brand New"}
                            </span>
                            {v.sku && (
                              <span className="ml-2 text-xs text-slate-400">#{v.sku}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                                isOut
                                  ? "bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300"
                                  : isLow
                                    ? "bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300"
                                    : "bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-300"
                              }`}
                            >
                              {v.stock_qty} unit
                              {isOut ? " (Habis)" : isLow ? " (Menipis)" : ""}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                            {formatRupiah(v.selling_price)}
                          </td>
                          {isOwner && (
                            <>
                              <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                                {formatRupiah(cost)}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={
                                    profitPerUnit >= 0
                                      ? "text-court-700 dark:text-court-400 font-medium"
                                      : "text-rose-600 dark:text-rose-400 font-medium"
                                  }
                                >
                                  {formatRupiah(profitPerUnit)}
                                </span>
                                <span className="ml-1.5 text-xs text-slate-400">
                                  ({margin}%)
                                </span>
                              </td>
                              <td className="px-4 py-2.5 font-medium text-slate-700 dark:text-slate-200">
                                {formatRupiah(v.stock_qty * v.selling_price)}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tambah / Edit Produk */}
      {showProductModal && isOwner && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingProductId ? "Edit Produk & Varian" : "Tambah Produk Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Produk
                </label>
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Contoh: Sepatu Nike GP atau Wilson Blade 98 V10"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kategori
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                  >
                    <option value="">-- Pilih Kategori --</option>
                    {initialCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Kategori baru..."
                      className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddQuickCategory}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium"
                    >
                      + Tambah
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Brand
                  </label>
                  <select
                    value={brandId}
                    onChange={(e) => setBrandId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800"
                  >
                    <option value="">-- Pilih Brand --</option>
                    {initialBrands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newBrandName}
                      onChange={(e) => setNewBrandName(e.target.value)}
                      placeholder="Brand baru..."
                      className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddQuickBrand}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium"
                    >
                      + Tambah
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Daftar Varian (Ukuran / Grip / Batch)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setVariants([
                        ...variants,
                        {
                          variantName: "",
                          sku: "",
                          stockQty: 1,
                          minStockThreshold: 1,
                          sellingPrice: variants[0]?.sellingPrice ?? 0,
                          avgCostPrice: variants[0]?.avgCostPrice ?? 0,
                          condition: variants[0]?.condition ?? "brand_new",
                        },
                      ])
                    }
                    className="text-xs font-semibold text-court-700 dark:text-court-400 hover:underline"
                  >
                    + Tambah Varian
                  </button>
                </div>

                <div className="space-y-2.5">
                  {variants.map((v, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-7 gap-2.5 items-end"
                    >
                      <div className="col-span-2 sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Nama Varian
                        </label>
                        <input
                          type="text"
                          required
                          value={v.variantName}
                          onChange={(e) => {
                            const next = [...variants];
                            next[idx] = { ...v, variantName: e.target.value };
                            setVariants(next);
                          }}
                          placeholder="Size 42 / Grip G2 / Standard"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Kondisi
                        </label>
                        <select
                          required
                          value={v.condition}
                          onChange={(e) => {
                            const next = [...variants];
                            next[idx] = {
                              ...v,
                              condition: e.target.value as "brand_new" | "preloved",
                            };
                            setVariants(next);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-900"
                        >
                          <option value="brand_new">Brand New</option>
                          <option value="preloved">Preloved</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Stok
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={v.stockQty}
                          onChange={(e) => {
                            const next = [...variants];
                            next[idx] = { ...v, stockQty: Number(e.target.value) };
                            setVariants(next);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Min. Alert
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={v.minStockThreshold}
                          onChange={(e) => {
                            const next = [...variants];
                            next[idx] = {
                              ...v,
                              minStockThreshold: Number(e.target.value),
                            };
                            setVariants(next);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Modal (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={v.avgCostPrice}
                          onChange={(e) => {
                            const next = [...variants];
                            next[idx] = { ...v, avgCostPrice: Number(e.target.value) };
                            setVariants(next);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Jual (Rp)
                        </label>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            min={0}
                            required
                            value={v.sellingPrice}
                            onChange={(e) => {
                              const next = [...variants];
                              next[idx] = { ...v, sellingPrice: Number(e.target.value) };
                              setVariants(next);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-900"
                          />
                          {variants.length > 1 && !v.id && (
                            <button
                              type="button"
                              onClick={() =>
                                setVariants(variants.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {savingProduct && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Smart Notes Importer */}
      {showImportModal && isOwner && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-court-600 dark:text-court-400" />
                  Import Cepat dari Notes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tempel daftar Stock Opname Anda (format:{" "}
                  <code>- Nama Barang [size] HargaJual (HargaModal)</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Satuan Harga di Notes:
                </span>
                <button
                  type="button"
                  onClick={() => handleParseNotes(notesInput, 1000)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                    priceMultiplier === 1000
                      ? "bg-court-50 dark:bg-court-900/50 border-court-500 text-court-700 dark:text-court-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Dalam Ribuan (× 1.000)
                </button>
                <button
                  type="button"
                  onClick={() => handleParseNotes(notesInput, 1)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                    priceMultiplier === 1
                      ? "bg-court-50 dark:bg-court-900/50 border-court-500 text-court-700 dark:text-court-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Nominal Penuh (× 1)
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleParseNotes(SAMPLE_NOTES_TEXT, priceMultiplier)}
                className="text-xs font-semibold text-court-700 dark:text-court-400 hover:underline"
              >
                Isi dengan Contoh Notes
              </button>
            </div>

            <textarea
              rows={6}
              value={notesInput}
              onChange={(e) => handleParseNotes(e.target.value, priceMultiplier)}
              placeholder={`Contoh:\n- Wilson Blade 98 V10 4000 (3400)\n- Sepatu Nike GP size 42 2500 (1800)`}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-court-500"
            />

            {skippedLines.length > 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Baris dilewati (header/tidak cocok pola harga):{" "}
                <span className="font-mono">{skippedLines.join(", ")}</span>
              </p>
            )}

            {parsedRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Pratinjau ({parsedRows.length} varian ·{" "}
                    {parsedRows.reduce((s, r) => s + r.qty, 0)} unit)
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    Total Modal:{" "}
                    <strong>
                      {formatRupiah(
                        parsedRows.reduce((s, r) => s + r.qty * r.costPrice, 0)
                      )}
                    </strong>{" "}
                    · Potensi Jual:{" "}
                    <strong className="text-court-700 dark:text-court-400">
                      {formatRupiah(
                        parsedRows.reduce((s, r) => s + r.qty * r.sellingPrice, 0)
                      )}
                    </strong>
                  </span>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Produk</th>
                        <th className="p-2 text-left">Varian</th>
                        <th className="p-2 text-left">Kategori</th>
                        <th className="p-2 text-left">Brand</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Modal (Rp)</th>
                        <th className="p-2 text-right">Jual (Rp)</th>
                        <th className="p-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {parsedRows.map((row, idx) => (
                        <tr
                          key={row.id}
                          className={
                            row.hasSellingPriceConflict
                              ? "bg-amber-50/50 dark:bg-amber-950/30"
                              : ""
                          }
                        >
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.productName}
                              onChange={(e) => {
                                const next = [...parsedRows];
                                next[idx] = { ...row, productName: e.target.value };
                                setParsedRows(next);
                              }}
                              className="w-40 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                            {row.noteInfo && (
                              <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">
                                {row.noteInfo}
                              </p>
                            )}
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.variantName}
                              onChange={(e) => {
                                const next = [...parsedRows];
                                next[idx] = { ...row, variantName: e.target.value };
                                setParsedRows(next);
                              }}
                              className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.categoryName}
                              onChange={(e) => {
                                const next = [...parsedRows];
                                next[idx] = { ...row, categoryName: e.target.value };
                                setParsedRows(next);
                              }}
                              className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.brandName}
                              onChange={(e) => {
                                const next = [...parsedRows];
                                next[idx] = { ...row, brandName: e.target.value };
                                setParsedRows(next);
                              }}
                              className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              min={1}
                              value={row.qty}
                              onChange={(e) => {
                                const next = [...parsedRows];
                                next[idx] = { ...row, qty: Number(e.target.value) };
                                setParsedRows(next);
                              }}
                              className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-right"
                            />
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.costPrice}
                              onChange={(e) => {
                                const next = [...parsedRows];
                                next[idx] = { ...row, costPrice: Number(e.target.value) };
                                setParsedRows(next);
                              }}
                              className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-right"
                            />
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.sellingPrice}
                              onChange={(e) => {
                                const next = [...parsedRows];
                                next[idx] = { ...row, sellingPrice: Number(e.target.value) };
                                setParsedRows(next);
                              }}
                              className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-right"
                            />
                          </td>
                          <td className="p-2">
                            <button
                              type="button"
                              onClick={() =>
                                setParsedRows(parsedRows.filter((_, i) => i !== idx))
                              }
                              className="p-1 text-slate-400 hover:text-rose-600"
                              title="Hapus baris"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {importMessage && (
              <div className="p-3 rounded-xl bg-court-50 dark:bg-court-950/50 border border-court-200 dark:border-court-900 text-xs text-court-800 dark:text-court-300 font-medium">
                {importMessage}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={parsedRows.length === 0 || importing}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Impor {parsedRows.length} Varian ke Katalog
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Export Price List */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="h-5 w-5 text-court-600 dark:text-court-400" />
                  Export Price List ke Notes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {exportItemCount} varian tersedia · Harga modal tidak disertakan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <textarea
              readOnly
              rows={14}
              value={exportText}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono focus:outline-none"
            />

            {exportMessage && (
              <p className="text-xs font-medium text-court-700 dark:text-court-300">
                {exportMessage}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleDownloadPriceList}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                <Download className="h-4 w-4" />
                Unduh .txt
              </button>
              <button
                type="button"
                onClick={handleCopyPriceList}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold"
              >
                <Copy className="h-4 w-4" />
                Salin ke Notes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
