import { calculateWeightedAverageCost } from "./format";

export interface ParsedNoteRow {
  id: string;
  rawLine: string;
  productName: string;
  variantName: string;
  categoryName: string;
  brandName: string;
  qty: number;
  sellingPrice: number;
  costPrice: number;
  hasSellingPriceConflict: boolean;
  noteInfo: string | null;
}

export interface NotesParseResult {
  items: ParsedNoteRow[];
  skippedLines: string[];
}

const KNOWN_BRANDS: Array<{ brand: string; keywords: RegExp }> = [
  { brand: "Wilson", keywords: /\b(wilson|rf01|pro staff|blade|clash|ultra)\b/i },
  { brand: "Babolat", keywords: /\b(babolat|pure aero|pure drive|pure strike)\b/i },
  { brand: "Yonex", keywords: /\b(yonex|vcore|ezone|percept)\b/i },
  { brand: "Head", keywords: /\b(head|speed|radical|gravity|boom|extreme)\b/i },
  { brand: "Asics", keywords: /\b(asics|gel[\s-]?res|res\s*x|court ff|solution speed)\b/i },
  { brand: "Nike", keywords: /\b(nike|vapor|court lite|gp challenge)\b/i },
  { brand: "Dunlop", keywords: /\b(dunlop)\b/i },
  { brand: "Tecnifibre", keywords: /\b(tecnifibre|t[\s-]?fight)\b/i },
  { brand: "Prince", keywords: /\b(prince)\b/i },
];

function detectBrand(text: string): string {
  for (const entry of KNOWN_BRANDS) {
    if (entry.keywords.test(text)) {
      return entry.brand;
    }
  }
  return "Lainnya";
}

function detectCategory(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(tas|bag|backpack|duffel|9r|6r|12r)\b/i.test(lower)) {
    return "Tas";
  }
  if (
    /\b(sepatu|shoes|size|vapor|court lite|gel[\s-]?res|res\s*x|court ff|barricade|ubersonic)\b/i.test(
      lower
    )
  ) {
    return "Sepatu";
  }
  if (/\b(bola|ball|kaleng|can|dus)\b/i.test(lower)) {
    return "Bola";
  }
  if (/\b(senar|string|reel|rpm|alu power|lynx|solinco|hyper[\s-]?g)\b/i.test(lower)) {
    return "Senar";
  }
  if (/\b(grip|overgrip|dampener|handuk|topi|wristband|kaos kaki)\b/i.test(lower)) {
    return "Grip & Aksesoris";
  }
  if (
    /\b(raket|racket|blade|pro staff|vcore|ezone|percept|pure aero|pure drive|clash|ultra|speed|radical|gravity|t[\s-]?fight)\b/i.test(
      lower
    )
  ) {
    return "Raket";
  }
  return "Lainnya";
}

function parseNumberToken(raw: string): number {
  // Handle "4000", "4.000", "4,000" -> remove thousand separators if 3 digits after dot/comma
  const cleaned = raw.trim().replace(/[.,](?=\d{3}\b)/g, "").replace(",", ".");
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : 0;
}

function extractVariantAndProduct(
  rawBody: string,
  category: string
): { productName: string; variantName: string } {
  let body = rawBody.trim();
  let variantName = "Standard";

  // Check explicit "size 42" or "size 43.5" or "sz 42"
  const explicitSize = body.match(/\b(?:size|sz|uk)\s+(\d{2}(?:[.,]\d)?)\b/i);
  if (explicitSize) {
    const sizeVal = explicitSize[1].replace(",", ".");
    variantName = `Size ${sizeVal}`;
    body = body.replace(explicitSize[0], " ").replace(/\s+/g, " ").trim();
    return { productName: body, variantName };
  }

  // For shoes, check trailing shoe size number like "Sepatu Vapor 12 43" or "Sepatu Asics Res X 43.5"
  if (category === "Sepatu") {
    const trailingSize = body.match(/\b(3[5-9]|4[0-7])(?:[.,](5))?$/);
    if (trailingSize) {
      const sizeVal = trailingSize[2] ? `${trailingSize[1]}.${trailingSize[2]}` : trailingSize[1];
      variantName = `Size ${sizeVal}`;
      body = body.slice(0, trailingSize.index).replace(/\s+/g, " ").trim();
      return { productName: body, variantName };
    }
  }

  // For rackets, check grip size like G2, G3, L2, L3
  if (category === "Raket") {
    const gripMatch = body.match(/\b([GL][1-5])\b/i);
    if (gripMatch) {
      variantName = `Grip ${gripMatch[1].toUpperCase()}`;
      body = body.replace(gripMatch[0], " ").replace(/\s+/g, " ").trim();
      return { productName: body, variantName };
    }
  }

  return { productName: body, variantName };
}

/**
 * Parse catatan Notes seperti:
 * - Wilson Blade 98 V10 4000 (3400)
 * - Sepatu Nike GP size 42 2500 (1800)
 */
export function parseStockNotes(
  text: string,
  options: { priceMultiplier?: number } = {}
): NotesParseResult {
  const multiplier = options.priceMultiplier ?? 1000;
  const lines = text.split(/\r?\n/);
  const rawItems: Array<ParsedNoteRow & { lineIdx: number }> = [];
  const skippedLines: string[] = [];

  lines.forEach((originalLine, idx) => {
    const trimmed = originalLine.trim();
    if (!trimmed) return;

    // Strip leading bullets / numbers
    const cleanedLine = trimmed.replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, "").trim();

    // Match "<name> <sellingPrice> (<costPrice>)" at end of line
    const fullMatch = cleanedLine.match(
      /^(.+?)\s+(\d+(?:[.,]\d+)?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*\)\s*$/
    );

    if (!fullMatch) {
      skippedLines.push(trimmed);
      return;
    }

    let body = fullMatch[1].trim();
    let qty = 1;

    // Optional leading qty like "2x Wilson Blade..."
    const qtyPrefix = body.match(/^(\d+)\s*[xX]\s+(.+)$/);
    if (qtyPrefix) {
      qty = Math.max(1, parseInt(qtyPrefix[1], 10));
      body = qtyPrefix[2].trim();
    }

    const sellingRaw = parseNumberToken(fullMatch[2]);
    const costRaw = parseNumberToken(fullMatch[3]);

    const sellingPrice = Math.round(sellingRaw * multiplier);
    const costPrice = Math.round(costRaw * multiplier);

    const categoryName = detectCategory(body);
    const brandName = detectBrand(body);
    const { productName, variantName } = extractVariantAndProduct(body, categoryName);

    rawItems.push({
      id: `note-${idx + 1}`,
      lineIdx: idx,
      rawLine: trimmed,
      productName: productName || body,
      variantName,
      categoryName,
      brandName,
      qty,
      sellingPrice,
      costPrice,
      hasSellingPriceConflict: false,
      noteInfo: null,
    });
  });

  // Smart grouping:
  // 1. Same productName + variantName + sellingPrice -> merge with WAC!
  // 2. Same productName + variantName but DIFFERENT sellingPrice -> split as distinct batch/variant and flag!
  const groupedByNameAndVariant = new Map<string, Array<ParsedNoteRow & { lineIdx: number }>>();
  for (const item of rawItems) {
    const key = `${item.productName.toLowerCase()}||${item.variantName.toLowerCase()}`;
    const list = groupedByNameAndVariant.get(key) ?? [];
    list.push(item);
    groupedByNameAndVariant.set(key, list);
  }

  const finalItems: ParsedNoteRow[] = [];

  for (const group of groupedByNameAndVariant.values()) {
    // Sub-group by sellingPrice
    const bySellingPrice = new Map<number, Array<ParsedNoteRow & { lineIdx: number }>>();
    for (const item of group) {
      const list = bySellingPrice.get(item.sellingPrice) ?? [];
      list.push(item);
      bySellingPrice.set(item.sellingPrice, list);
    }

    const hasMultipleSellingPrices = bySellingPrice.size > 1;
    let batchCounter = 1;

    for (const samePriceItems of bySellingPrice.values()) {
      const base = samePriceItems[0];
      let totalQty = 0;
      let avgCost = 0;
      const costs: number[] = [];

      for (const entry of samePriceItems) {
        avgCost = calculateWeightedAverageCost(totalQty, avgCost, entry.qty, entry.costPrice);
        totalQty += entry.qty;
        costs.push(entry.costPrice);
      }

      let variantName = base.variantName;
      const notes: string[] = [];

      if (samePriceItems.length > 1) {
        notes.push(
          `Digabung ${samePriceItems.length} baris (modal rata-rata WAC)`
        );
      }

      if (hasMultipleSellingPrices) {
        variantName =
          base.variantName === "Standard"
            ? `Batch #${batchCounter}`
            : `${base.variantName} (Batch #${batchCounter})`;
        notes.push("Harga jual berbeda dengan baris lain — silakan sesuaikan nama varian bila perlu");
        batchCounter += 1;
      }

      finalItems.push({
        id: base.id,
        rawLine: samePriceItems.map((i) => i.rawLine).join(" | "),
        productName: base.productName,
        variantName,
        categoryName: base.categoryName,
        brandName: base.brandName,
        qty: totalQty,
        sellingPrice: base.sellingPrice,
        costPrice: avgCost,
        hasSellingPriceConflict: hasMultipleSellingPrices,
        noteInfo: notes.length > 0 ? notes.join(" · ") : null,
      });
    }
  }

  return { items: finalItems, skippedLines };
}
