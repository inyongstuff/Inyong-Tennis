import test from "node:test";
import assert from "node:assert/strict";
import { parseStockNotes } from "./notes-parser";

const SAMPLE_NOTES = `Stock Opname
- Wilson Blade 98 V10 4000 (3400)
- Wilson Pro Staff V15 3800 (3200)
- Yonex Vcore 100 2026 3500 (3100)
- Yonex Vcore 98L 2026 3500 (3050)
- Yonex Ezone 98 Blast Blue 3500 (2650)
- Yonex Vcore 98L 2026 4300 (3750)
- Wilson Blade 98 Noir 3000 (2100)
- Wilson Blade 98 V9 Tsitsipas 3500 (3000)
- Wilson Pro Staff V15 3500 (2900)
- Sepatu Nike GP size 43 2500 (2000)
- Sepatu Nike GP size 42 2500 (1800)
- Sepatu Nike GP size 41 2500 (1800)
- Sepatu Nike GP size 42 2500 (1400)
- Sepatu Vapor 12 43 2000 (1800)
- Sepatu Asics Res X 43.5 1500 (1300)
- Vapor Lite 3 size 44 700 (350)
- Vapor Lite 3 size 36.5 700 (350)
- Court Lite 4 size 44 700 (350)
- Tas Wilson RF01 1000 (600)
- Tas Babolat 9R Drive 1000 (1000)`;

test("parseStockNotes parses user sample stock opname accurately", () => {
  const result = parseStockNotes(SAMPLE_NOTES, { priceMultiplier: 1000 });

  // "Stock Opname" header skipped
  assert.deepEqual(result.skippedLines, ["Stock Opname"]);

  // 20 item lines -> Nike GP size 42 (2 identical selling prices) merges into 1 row of qty 2 = 19 rows
  assert.equal(result.items.length, 19);

  // Total physical stock = 20 units
  const totalQty = result.items.reduce((sum, item) => sum + item.qty, 0);
  assert.equal(totalQty, 20);

  // Total cost = sum of all 20 bracketed costs * 1000 = 39,900,000
  const totalCost = result.items.reduce((sum, item) => sum + item.qty * item.costPrice, 0);
  assert.equal(totalCost, 39_900_000);

  // Total expected revenue = sum of all 20 selling prices * 1000 = 50,200,000
  const totalRevenue = result.items.reduce((sum, item) => sum + item.qty * item.sellingPrice, 0);
  assert.equal(totalRevenue, 50_200_000);

  // Check Nike GP size 42 WAC merge (1800 & 1400 -> avg 1600)
  const nike42 = result.items.find(
    (i) => i.productName === "Sepatu Nike GP" && i.variantName === "Size 42"
  );
  assert.ok(nike42);
  assert.equal(nike42.qty, 2);
  assert.equal(nike42.costPrice, 1_600_000);
  assert.equal(nike42.sellingPrice, 2_500_000);
  assert.equal(nike42.categoryName, "Sepatu");
  assert.equal(nike42.brandName, "Nike");

  // Check shoe without explicit "size" keyword: Sepatu Asics Res X 43.5
  const asics = result.items.find((i) => i.productName === "Sepatu Asics Res X");
  assert.ok(asics);
  assert.equal(asics.variantName, "Size 43.5");
  assert.equal(asics.brandName, "Asics");
  assert.equal(asics.categoryName, "Sepatu");

  // Check different selling prices for Yonex Vcore 98L 2026 are kept distinct & flagged
  const vcore98l = result.items.filter((i) => i.productName === "Yonex Vcore 98L 2026");
  assert.equal(vcore98l.length, 2);
  assert.ok(vcore98l.every((i) => i.hasSellingPriceConflict));
});
