/**
 * Format angka menjadi mata uang Rupiah (IDR).
 */
export function formatRupiah(amount: number | null | undefined): string {
  const safe = Number.isFinite(amount) ? Math.round(Number(amount)) : 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(safe);
}

/**
 * Format angka singkat (misal Rp 12,5 jt) untuk tampilan kartu ringkas di HP.
 */
export function formatRupiahCompact(amount: number | null | undefined): string {
  const safe = Number.isFinite(amount) ? Number(amount) : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 2 })} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 2 })} jt`;
  }
  return formatRupiah(safe);
}

/**
 * Format tanggal dan waktu ke format Indonesia (WIB/lokal).
 */
export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return "-";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDateShort(iso: string | Date | null | undefined): string {
  if (!iso) return "-";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Hitung persentase margin kotor terhadap harga jual.
 */
export function calculateMarginPercent(sellingPrice: number, costPrice: number): number {
  if (sellingPrice <= 0) return 0;
  return Math.round(((sellingPrice - costPrice) / sellingPrice) * 1000) / 10;
}

/**
 * Hitung Weighted Average Cost (WAC) baru saat restock.
 */
export function calculateWeightedAverageCost(
  currentQty: number,
  currentAvgCost: number,
  incomingQty: number,
  incomingUnitCost: number
): number {
  if (incomingQty <= 0) return Math.round(currentAvgCost);
  if (currentQty <= 0) return Math.round(incomingUnitCost);
  const totalValue = currentQty * currentAvgCost + incomingQty * incomingUnitCost;
  return Math.round(totalValue / (currentQty + incomingQty));
}
