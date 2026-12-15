import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { calculateWeightedAverageCost } from "./format";
import { parseStockNotes, type ParsedNoteRow } from "./notes-parser";
import type {
  Brand,
  Category,
  MovementType,
  PaymentStatus,
  ProductWithVariants,
  RestockRequestView,
  RestockStatus,
  SaleView,
  StockMovementView,
  UserProfile,
  UserRole,
} from "@/types/database";
import type { SaveProductInput } from "@/app/actions";

interface DemoVariantRow {
  id: string;
  product_id: string;
  sku: string | null;
  variant_name: string;
  stock_qty: number;
  min_stock_threshold: number;
  selling_price: number;
  condition?: "brand_new" | "preloved";
  is_active: boolean;
}

interface DemoProductRow {
  id: string;
  name: string;
  category_id: string | null;
  brand_id: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

interface DemoRestockRow {
  id: string;
  requested_by: string;
  supplier_name: string | null;
  notes: string | null;
  status: RestockStatus;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
}

interface DemoRestockItemRow {
  id: string;
  restock_id: string;
  variant_id: string;
  qty: number;
  condition?: "brand_new" | "preloved";
}

interface DemoSaleRow {
  id: string;
  invoice_no: string;
  customer_name: string;
  payment_method: string;
  payment_status: PaymentStatus;
  total_amount: number;
  paid_amount: number;
  notes: string | null;
  created_by: string;
  created_at: string;
}

interface DemoSaleItemRow {
  id: string;
  sale_id: string;
  item_type: "product" | "service";
  variant_id: string | null;
  item_name: string;
  qty: number;
  unit_price: number;
  subtotal: number;
}

interface DemoSalePaymentRow {
  id: string;
  sale_id: string;
  amount: number;
  payment_method: string;
  note: string | null;
  recorded_by: string;
  paid_at: string;
}

interface DemoMovementRow {
  id: string;
  variant_id: string;
  movement_type: MovementType;
  qty_change: number;
  stock_before: number;
  stock_after: number;
  reference_id: string | null;
  note: string | null;
  created_by: string;
  created_at: string;
}

export interface DemoDatabase {
  profiles: UserProfile[];
  categories: Category[];
  brands: Brand[];
  products: DemoProductRow[];
  variants: DemoVariantRow[];
  variantCosts: Record<string, number>;
  restockRequests: DemoRestockRow[];
  restockItems: DemoRestockItemRow[];
  restockItemCosts: Record<string, { unit_cost: number; total_cost: number }>;
  sales: DemoSaleRow[];
  saleItems: DemoSaleItemRow[];
  saleItemCosts: Record<string, number>;
  salePayments: DemoSalePaymentRow[];
  stockMovements: DemoMovementRow[];
}

const DEMO_DB_PATH = path.join(process.cwd(), ".demo-db.json");
let memoryDemoDb: DemoDatabase | null = null;

const OWNER_ID = "00000000-0000-0000-0000-000000000001";
const ADMIN_ID = "00000000-0000-0000-0000-000000000002";

const INITIAL_NOTES_SEED = `Stock Opname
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

function uuid(): string {
  return crypto.randomUUID();
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function createSeedDatabase(): DemoDatabase {
  const now = Date.now();
  const isoAgo = (hours: number) => new Date(now - hours * 3600_000).toISOString();

  const profiles: UserProfile[] = [
    {
      id: OWNER_ID,
      email: "owner@kasbulantennis.demo",
      full_name: "Albana (Owner)",
      role: "owner",
      is_active: true,
      created_at: isoAgo(120),
    },
    {
      id: ADMIN_ID,
      email: "admin@kasbulantennis.demo",
      full_name: "Raka (Admin Toko)",
      role: "admin",
      is_active: true,
      created_at: isoAgo(100),
    },
  ];

  const categories: Category[] = [
    { id: "cat-raket", name: "Raket", slug: "raket", sort_order: 1 },
    { id: "cat-sepatu", name: "Sepatu", slug: "sepatu", sort_order: 2 },
    { id: "cat-bola", name: "Bola", slug: "bola", sort_order: 3 },
    { id: "cat-senar", name: "Senar", slug: "senar", sort_order: 4 },
    { id: "cat-tas", name: "Tas", slug: "tas", sort_order: 5 },
    { id: "cat-grip", name: "Grip & Aksesoris", slug: "grip-aksesoris", sort_order: 6 },
    { id: "cat-lainnya", name: "Lainnya", slug: "lainnya", sort_order: 7 },
  ];

  const brands: Brand[] = [
    { id: "br-wilson", name: "Wilson" },
    { id: "br-babolat", name: "Babolat" },
    { id: "br-yonex", name: "Yonex" },
    { id: "br-head", name: "Head" },
    { id: "br-asics", name: "Asics" },
    { id: "br-nike", name: "Nike" },
    { id: "br-dunlop", name: "Dunlop" },
    { id: "br-tecnifibre", name: "Tecnifibre" },
    { id: "br-prince", name: "Prince" },
    { id: "br-lainnya", name: "Lainnya" },
  ];

  const products: DemoProductRow[] = [];
  const variants: DemoVariantRow[] = [];
  const variantCosts: Record<string, number> = {};
  const stockMovements: DemoMovementRow[] = [];

  const parsed = parseStockNotes(INITIAL_NOTES_SEED, { priceMultiplier: 1000 });
  const productByName = new Map<string, DemoProductRow>();

  for (const row of parsed.items) {
    let cat = categories.find(
      (c) => c.name.toLowerCase() === row.categoryName.toLowerCase()
    );
    if (!cat) {
      cat = {
        id: uuid(),
        name: row.categoryName,
        slug: slugify(row.categoryName),
        sort_order: 50,
      };
      categories.push(cat);
    }

    let br = brands.find((b) => b.name.toLowerCase() === row.brandName.toLowerCase());
    if (!br) {
      br = { id: uuid(), name: row.brandName };
      brands.push(br);
    }

    let prod = productByName.get(row.productName.toLowerCase());
    if (!prod) {
      prod = {
        id: uuid(),
        name: row.productName,
        category_id: cat.id,
        brand_id: br.id,
        description: null,
        is_active: true,
        created_at: isoAgo(72),
      };
      products.push(prod);
      productByName.set(row.productName.toLowerCase(), prod);
    }

    const vId = uuid();
    variants.push({
      id: vId,
      product_id: prod.id,
      sku: null,
      variant_name: row.variantName,
      stock_qty: row.qty,
      min_stock_threshold: 1,
      selling_price: row.sellingPrice,
      is_active: true,
    });
    variantCosts[vId] = row.costPrice;

    stockMovements.push({
      id: uuid(),
      variant_id: vId,
      movement_type: "initial_import",
      qty_change: row.qty,
      stock_before: 0,
      stock_after: row.qty,
      reference_id: null,
      note: "Import awal dari Stock Opname Notes",
      created_by: OWNER_ID,
      created_at: isoAgo(72),
    });
  }

  // Add a couple of extra tennis accessories (Bola & Senar) so all categories shine
  const bolaProdId = uuid();
  products.push({
    id: bolaProdId,
    name: "Bola Tennis Dunlop Fort All Court (Kaleng 4)",
    category_id: "cat-bola",
    brand_id: "br-dunlop",
    description: null,
    is_active: true,
    created_at: isoAgo(60),
  });
  const bolaVarId = uuid();
  variants.push({
    id: bolaVarId,
    product_id: bolaProdId,
    sku: "DNL-FORT-4",
    variant_name: "Kaleng 4 Bola",
    stock_qty: 12,
    min_stock_threshold: 5,
    selling_price: 135_000,
    is_active: true,
  });
  variantCosts[bolaVarId] = 95_000;

  const senarProdId = uuid();
  products.push({
    id: senarProdId,
    name: "Senar Babolat RPM Blast 1.25mm",
    category_id: "cat-senar",
    brand_id: "br-babolat",
    description: null,
    is_active: true,
    created_at: isoAgo(60),
  });
  const senarVarId = uuid();
  variants.push({
    id: senarVarId,
    product_id: senarProdId,
    sku: "BAB-RPM-125",
    variant_name: "Set 12m (Hitam)",
    stock_qty: 4,
    min_stock_threshold: 5,
    selling_price: 230_000,
    is_active: true,
  });
  variantCosts[senarVarId] = 165_000;

  // Sample sales transactions (already happened)
  const sale1Id = uuid();
  const sale1Item1Id = uuid();
  const sale1Item2Id = uuid();
  const sale2Id = uuid();
  const sale2Item1Id = uuid();

  const sales: DemoSaleRow[] = [
    {
      id: sale1Id,
      invoice_no: "INV-20261213-DEMO1",
      customer_name: "Pak Hendra (Lapangan Senayan)",
      payment_method: "Transfer",
      payment_status: "paid",
      total_amount: 280_000,
      paid_amount: 280_000,
      notes: "Pasang tarikan 52 lbs",
      created_by: ADMIN_ID,
      created_at: isoAgo(26),
    },
    {
      id: sale2Id,
      invoice_no: "INV-20261214-DEMO2",
      customer_name: "Coach Dimas",
      payment_method: "Transfer",
      payment_status: "partial",
      total_amount: 540_000,
      paid_amount: 300_000,
      notes: "DP 300rb, sisa minggu depan",
      created_by: OWNER_ID,
      created_at: isoAgo(5),
    },
  ];

  const saleItems: DemoSaleItemRow[] = [
    {
      id: sale1Item1Id,
      sale_id: sale1Id,
      item_type: "product",
      variant_id: senarVarId,
      item_name: "Senar Babolat RPM Blast 1.25mm - Set 12m (Hitam)",
      qty: 1,
      unit_price: 230_000,
      subtotal: 230_000,
    },
    {
      id: sale1Item2Id,
      sale_id: sale1Id,
      item_type: "service",
      variant_id: null,
      item_name: "Jasa Pasang Senar",
      qty: 1,
      unit_price: 50_000,
      subtotal: 50_000,
    },
    {
      id: sale2Item1Id,
      sale_id: sale2Id,
      item_type: "product",
      variant_id: bolaVarId,
      item_name: "Bola Tennis Dunlop Fort All Court (Kaleng 4) - Kaleng 4 Bola",
      qty: 4,
      unit_price: 135_000,
      subtotal: 540_000,
    },
  ];

  const saleItemCosts: Record<string, number> = {
    [sale1Item1Id]: 165_000,
    [sale1Item2Id]: 0,
    [sale2Item1Id]: 95_000,
  };

  const salePayments: DemoSalePaymentRow[] = [
    {
      id: uuid(),
      sale_id: sale1Id,
      amount: 280_000,
      payment_method: "Transfer",
      note: "Pembayaran lunas",
      recorded_by: ADMIN_ID,
      paid_at: isoAgo(26),
    },
    {
      id: uuid(),
      sale_id: sale2Id,
      amount: 300_000,
      payment_method: "Transfer",
      note: "Pembayaran DP",
      recorded_by: OWNER_ID,
      paid_at: isoAgo(5),
    },
  ];

  // Sample pending restock request submitted by Admin
  const reqId = uuid();
  const reqItemId = uuid();
  const restockRequests: DemoRestockRow[] = [
    {
      id: reqId,
      requested_by: ADMIN_ID,
      supplier_name: "Distributor Dunlop Indonesia",
      notes: "Barang baru sampai toko, mohon konfirmasi modalnya ya Pak",
      status: "pending_cost",
      confirmed_by: null,
      confirmed_at: null,
      created_at: isoAgo(2),
    },
  ];
  const restockItems: DemoRestockItemRow[] = [
    {
      id: reqItemId,
      restock_id: reqId,
      variant_id: bolaVarId,
      qty: 10,
    },
  ];

  return {
    profiles,
    categories,
    brands,
    products,
    variants,
    variantCosts,
    restockRequests,
    restockItems,
    restockItemCosts: {},
    sales,
    saleItems,
    saleItemCosts,
    salePayments,
    stockMovements,
  };
}

export function readDemoDb(): DemoDatabase {
  if (memoryDemoDb) return memoryDemoDb;

  try {
    if (fs.existsSync(DEMO_DB_PATH)) {
      const raw = fs.readFileSync(DEMO_DB_PATH, "utf-8");
      memoryDemoDb = JSON.parse(raw) as DemoDatabase;
      return memoryDemoDb;
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }

  const seed = createSeedDatabase();
  memoryDemoDb = seed;
  try {
    writeDemoDb(seed);
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : "";
    if (code !== "EROFS" && code !== "EPERM") throw error;
  }
  return seed;
}

export function writeDemoDb(db: DemoDatabase): void {
  memoryDemoDb = db;
  try {
    fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(db, null, 2), "utf-8");
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : "";
    if (code !== "EROFS" && code !== "EPERM") throw error;
  }
}

export function resetDemoDb(): void {
  const seed = createSeedDatabase();
  writeDemoDb(seed);
}

export function getDemoProfileByRole(role: UserRole): UserProfile {
  const db = readDemoDb();
  const found = db.profiles.find((p) => p.role === role && p.is_active);
  if (found) return found;
  return db.profiles[0];
}

// ============================================================================
// QUERY HELPERS (Respecting Owner vs Admin isolation)
// ============================================================================

export function demoGetCatalogData(role: UserRole): {
  categories: Category[];
  brands: Brand[];
  products: ProductWithVariants[];
} {
  const db = readDemoDb();
  const catMap = new Map(db.categories.map((c) => [c.id, c]));
  const brandMap = new Map(db.brands.map((b) => [b.id, b]));

  const products: ProductWithVariants[] = db.products
    .filter((p) => p.is_active)
    .map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      is_active: p.is_active,
      category_id: p.category_id,
      brand_id: p.brand_id,
      category: p.category_id ? (catMap.get(p.category_id) ?? null) : null,
      brand: p.brand_id ? (brandMap.get(p.brand_id) ?? null) : null,
      created_at: p.created_at,
      variants: db.variants
        .filter((v) => v.product_id === p.id && v.is_active)
        .map((v) => ({
          id: v.id,
          product_id: v.product_id,
          sku: v.sku,
          variant_name: v.variant_name,
          stock_qty: v.stock_qty,
          min_stock_threshold: v.min_stock_threshold,
          selling_price: v.selling_price,
          condition: v.condition ?? "brand_new",
          is_active: v.is_active,
          ...(role === "owner" ? { avg_cost_price: db.variantCosts[v.id] ?? 0 } : {}),
        })),
    }));

  return {
    categories: [...db.categories].sort((a, b) => a.sort_order - b.sort_order),
    brands: [...db.brands].sort((a, b) => a.name.localeCompare(b.name)),
    products,
  };
}

export function demoGetSalesData(role: UserRole): SaleView[] {
  const db = readDemoDb();
  const profileMap = new Map(db.profiles.map((p) => [p.id, p.full_name]));

  return [...db.sales]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((s) => ({
      ...s,
      creator_name: profileMap.get(s.created_by) ?? "Staf",
      items: db.saleItems
        .filter((it) => it.sale_id === s.id)
        .map((it) => ({
          ...it,
          ...(role === "owner"
            ? { unit_cost_snapshot: db.saleItemCosts[it.id] ?? 0 }
            : {}),
        })),
      payments: db.salePayments
        .filter((pm) => pm.sale_id === s.id)
        .sort((a, b) => a.paid_at.localeCompare(b.paid_at)),
    }));
}

export function demoGetRestockAndMovements(role: UserRole): {
  requests: RestockRequestView[];
  movements: StockMovementView[];
} {
  const db = readDemoDb();
  const profileMap = new Map(db.profiles.map((p) => [p.id, p.full_name]));
  const productMap = new Map(db.products.map((p) => [p.id, p.name]));
  const variantMap = new Map(
    db.variants.map((v) => [
      v.id,
      {
        product_name: productMap.get(v.product_id) ?? "Produk",
        variant_name: v.variant_name,
        stock_qty: v.stock_qty,
      },
    ])
  );

  const requests: RestockRequestView[] = [...db.restockRequests]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => ({
      ...r,
      requester_name: profileMap.get(r.requested_by) ?? "Staf",
      items: db.restockItems
        .filter((ri) => ri.restock_id === r.id)
        .map((ri) => {
          const vInfo = variantMap.get(ri.variant_id);
          const costInfo = db.restockItemCosts[ri.id];
          return {
            ...ri,
            condition: ri.condition ?? "brand_new",
            product_name: vInfo?.product_name ?? "Produk",
            variant_name: vInfo?.variant_name ?? "-",
            current_stock: vInfo?.stock_qty ?? 0,
            ...(role === "owner" && costInfo
              ? { unit_cost: costInfo.unit_cost, total_cost: costInfo.total_cost }
              : {}),
          };
        }),
    }));

  const movements: StockMovementView[] = [...db.stockMovements]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 150)
    .map((m) => {
      const vInfo = variantMap.get(m.variant_id);
      return {
        id: m.id,
        variant_id: m.variant_id,
        product_name: vInfo?.product_name ?? "Produk",
        variant_name: vInfo?.variant_name ?? "-",
        movement_type: m.movement_type,
        qty_change: m.qty_change,
        stock_before: m.stock_before,
        stock_after: m.stock_after,
        note: m.note,
        actor_name: profileMap.get(m.created_by) ?? "Staf",
        created_at: m.created_at,
      };
    });

  return { requests, movements };
}

export function demoGetNavBadges(role: UserRole) {
  const db = readDemoDb();
  const lowStockCount = db.variants.filter(
    (v) => v.is_active && v.stock_qty <= v.min_stock_threshold
  ).length;
  const pendingRestockCount =
    role === "owner"
      ? db.restockRequests.filter((r) => r.status === "pending_cost").length
      : 0;
  return { lowStockCount, pendingRestockCount };
}

// ============================================================================
// MUTATION HELPERS
// ============================================================================

export function demoCreateCategory(name: string) {
  const db = readDemoDb();
  const clean = name.trim();
  if (!clean) throw new Error("Nama kategori wajib diisi");
  if (db.categories.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error("Kategori sudah ada");
  }
  db.categories.push({ id: uuid(), name: clean, slug: slugify(clean), sort_order: 99 });
  writeDemoDb(db);
}

export function demoCreateBrand(name: string) {
  const db = readDemoDb();
  const clean = name.trim();
  if (!clean) throw new Error("Nama brand wajib diisi");
  if (db.brands.some((b) => b.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error("Brand sudah ada");
  }
  db.brands.push({ id: uuid(), name: clean });
  writeDemoDb(db);
}

export function demoSaveProductWithVariants(actorId: string, input: SaveProductInput) {
  const db = readDemoDb();
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error("Nama produk wajib diisi");

  let productId = input.productId;
  if (productId) {
    const prod = db.products.find((p) => p.id === productId);
    if (!prod) throw new Error("Produk tidak ditemukan");
    prod.name = cleanName;
    prod.category_id = input.categoryId || null;
    prod.brand_id = input.brandId || null;
    prod.description = input.description?.trim() || null;
  } else {
    productId = uuid();
    db.products.unshift({
      id: productId,
      name: cleanName,
      category_id: input.categoryId || null,
      brand_id: input.brandId || null,
      description: input.description?.trim() || null,
      is_active: true,
      created_at: new Date().toISOString(),
    });
  }

  for (const v of input.variants) {
    const vName = v.variantName.trim() || "Standard";
    if (v.id) {
      const existing = db.variants.find((item) => item.id === v.id);
      if (!existing) continue;
      const oldQty = existing.stock_qty;
      const newQty = Math.max(0, Math.round(v.stockQty));
      existing.variant_name = vName;
      existing.sku = v.sku?.trim() || null;
      existing.stock_qty = newQty;
      existing.min_stock_threshold = Math.max(0, Math.round(v.minStockThreshold));
      existing.selling_price = Math.max(0, Math.round(v.sellingPrice));
      existing.condition = v.condition;
      db.variantCosts[existing.id] = Math.max(0, Math.round(v.avgCostPrice));

      if (oldQty !== newQty) {
        db.stockMovements.unshift({
          id: uuid(),
          variant_id: existing.id,
          movement_type: "adjustment",
          qty_change: newQty - oldQty,
          stock_before: oldQty,
          stock_after: newQty,
          reference_id: null,
          note: "Update produk/varian oleh Owner",
          created_by: actorId,
          created_at: new Date().toISOString(),
        });
      }
    } else {
      const newId = uuid();
      const initQty = Math.max(0, Math.round(v.stockQty));
      db.variants.push({
        id: newId,
        product_id: productId,
        sku: v.sku?.trim() || null,
        variant_name: vName,
        stock_qty: initQty,
        min_stock_threshold: Math.max(0, Math.round(v.minStockThreshold)),
        selling_price: Math.max(0, Math.round(v.sellingPrice)),
        condition: v.condition,
        is_active: true,
      });
      db.variantCosts[newId] = Math.max(0, Math.round(v.avgCostPrice));
      if (initQty > 0) {
        db.stockMovements.unshift({
          id: uuid(),
          variant_id: newId,
          movement_type: "initial_import",
          qty_change: initQty,
          stock_before: 0,
          stock_after: initQty,
          reference_id: null,
          note: "Stok awal produk baru",
          created_by: actorId,
          created_at: new Date().toISOString(),
        });
      }
    }
  }

  writeDemoDb(db);
}

export function demoArchiveProduct(productId: string) {
  const db = readDemoDb();
  const prod = db.products.find((p) => p.id === productId);
  if (prod) prod.is_active = false;
  for (const v of db.variants) {
    if (v.product_id === productId) v.is_active = false;
  }
  writeDemoDb(db);
}

export function demoImportNotesBatch(actorId: string, rows: ParsedNoteRow[]) {
  const db = readDemoDb();
  let importedCount = 0;

  for (const row of rows) {
    const cleanCat = row.categoryName.trim() || "Lainnya";
    let cat = db.categories.find(
      (c) => c.name.toLowerCase() === cleanCat.toLowerCase()
    );
    if (!cat) {
      cat = { id: uuid(), name: cleanCat, slug: slugify(cleanCat), sort_order: 50 };
      db.categories.push(cat);
    }

    const cleanBrand = row.brandName.trim() || "Lainnya";
    let br = db.brands.find((b) => b.name.toLowerCase() === cleanBrand.toLowerCase());
    if (!br) {
      br = { id: uuid(), name: cleanBrand };
      db.brands.push(br);
    }

    const cleanProd = row.productName.trim();
    let prod = db.products.find(
      (p) => p.is_active && p.name.toLowerCase() === cleanProd.toLowerCase()
    );
    if (!prod) {
      prod = {
        id: uuid(),
        name: cleanProd,
        category_id: cat.id,
        brand_id: br.id,
        description: null,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      db.products.unshift(prod);
    }

    const cleanVar = row.variantName.trim() || "Standard";
    const existingVar = db.variants.find(
      (v) =>
        v.is_active &&
        v.product_id === prod!.id &&
        v.variant_name.toLowerCase() === cleanVar.toLowerCase()
    );

    if (existingVar) {
      const oldQty = existingVar.stock_qty;
      const oldCost = db.variantCosts[existingVar.id] ?? 0;
      const newQty = oldQty + Math.max(0, row.qty);
      db.variantCosts[existingVar.id] = calculateWeightedAverageCost(
        oldQty,
        oldCost,
        row.qty,
        row.costPrice
      );
      existingVar.stock_qty = newQty;
      existingVar.selling_price = Math.max(0, Math.round(row.sellingPrice));

      if (row.qty > 0) {
        db.stockMovements.unshift({
          id: uuid(),
          variant_id: existingVar.id,
          movement_type: "initial_import",
          qty_change: row.qty,
          stock_before: oldQty,
          stock_after: newQty,
          reference_id: null,
          note: "Import dari Notes (digabung WAC)",
          created_by: actorId,
          created_at: new Date().toISOString(),
        });
      }
    } else {
      const newId = uuid();
      const initQty = Math.max(0, Math.round(row.qty));
      db.variants.push({
        id: newId,
        product_id: prod.id,
        sku: null,
        variant_name: cleanVar,
        stock_qty: initQty,
        min_stock_threshold: 1,
        selling_price: Math.max(0, Math.round(row.sellingPrice)),
        is_active: true,
      });
      db.variantCosts[newId] = Math.max(0, Math.round(row.costPrice));
      if (initQty > 0) {
        db.stockMovements.unshift({
          id: uuid(),
          variant_id: newId,
          movement_type: "initial_import",
          qty_change: initQty,
          stock_before: 0,
          stock_after: initQty,
          reference_id: null,
          note: "Import dari Notes",
          created_by: actorId,
          created_at: new Date().toISOString(),
        });
      }
    }

    importedCount += 1;
  }

  writeDemoDb(db);
  return { importedCount };
}

export function demoCreateSale(
  actorId: string,
  payload: {
    customerName: string;
    paymentMethod: string;
    paidAmount: number;
    notes?: string;
    items: Array<{
      item_type: "product" | "service";
      variant_id?: string | null;
      item_name: string;
      qty: number;
      unit_price: number;
    }>;
  }
) {
  const db = readDemoDb();
  if (!payload.items.length) throw new Error("Minimal harus ada 1 item dalam transaksi");

  let totalAmount = 0;
  for (const it of payload.items) {
    if (it.qty <= 0 || it.unit_price < 0) throw new Error("Qty dan harga harus valid");
    totalAmount += it.qty * it.unit_price;
  }

  const paidAmount = Math.min(totalAmount, Math.max(0, Math.round(payload.paidAmount)));
  const status: PaymentStatus =
    totalAmount === 0 || paidAmount >= totalAmount
      ? "paid"
      : paidAmount > 0
        ? "partial"
        : "unpaid";

  const saleId = uuid();
  const invoiceNo = `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${saleId
    .replace(/-/g, "")
    .slice(0, 5)
    .toUpperCase()}`;

  for (const it of payload.items) {
    const itemId = uuid();
    const subtotal = it.qty * it.unit_price;
    if (it.item_type === "product") {
      const variant = db.variants.find((v) => v.id === it.variant_id);
      if (!variant) throw new Error("Varian produk tidak ditemukan");
      if (variant.stock_qty < it.qty) {
        throw new Error(`Stok tidak mencukupi untuk ${it.item_name}`);
      }
      const before = variant.stock_qty;
      const after = before - it.qty;
      variant.stock_qty = after;

      const prod = db.products.find((p) => p.id === variant.product_id);
      const displayName = `${prod?.name ?? it.item_name}${
        variant.variant_name !== "Standard" ? ` - ${variant.variant_name}` : ""
      }`;

      db.saleItems.push({
        id: itemId,
        sale_id: saleId,
        item_type: "product",
        variant_id: variant.id,
        item_name: displayName,
        qty: it.qty,
        unit_price: it.unit_price,
        subtotal,
      });
      db.saleItemCosts[itemId] = db.variantCosts[variant.id] ?? 0;

      db.stockMovements.unshift({
        id: uuid(),
        variant_id: variant.id,
        movement_type: "sale",
        qty_change: -it.qty,
        stock_before: before,
        stock_after: after,
        reference_id: saleId,
        note: `Penjualan ${invoiceNo} (${payload.customerName || "Umum"})`,
        created_by: actorId,
        created_at: new Date().toISOString(),
      });
    } else {
      db.saleItems.push({
        id: itemId,
        sale_id: saleId,
        item_type: "service",
        variant_id: null,
        item_name: it.item_name,
        qty: it.qty,
        unit_price: it.unit_price,
        subtotal,
      });
      db.saleItemCosts[itemId] = 0;
    }
  }

  db.sales.unshift({
    id: saleId,
    invoice_no: invoiceNo,
    customer_name: payload.customerName || "Pelanggan Umum",
    payment_method: payload.paymentMethod || "Transfer",
    payment_status: status,
    total_amount: totalAmount,
    paid_amount: paidAmount,
    notes: payload.notes?.trim() || null,
    created_by: actorId,
    created_at: new Date().toISOString(),
  });

  if (paidAmount > 0) {
    db.salePayments.push({
      id: uuid(),
      sale_id: saleId,
      amount: paidAmount,
      payment_method: payload.paymentMethod || "Transfer",
      note: status === "paid" ? "Pembayaran lunas" : "Pembayaran DP",
      recorded_by: actorId,
      paid_at: new Date().toISOString(),
    });
  }

  writeDemoDb(db);
  return saleId;
}

export function demoRecordSalePayment(
  actorId: string,
  payload: { saleId: string; amount: number; paymentMethod: string; note?: string }
) {
  const db = readDemoDb();
  const sale = db.sales.find((s) => s.id === payload.saleId);
  if (!sale) throw new Error("Transaksi tidak ditemukan");
  if (sale.payment_status === "paid") throw new Error("Transaksi sudah lunas");

  const applied = Math.min(payload.amount, sale.total_amount - sale.paid_amount);
  sale.paid_amount += applied;
  sale.payment_status = sale.paid_amount >= sale.total_amount ? "paid" : "partial";

  db.salePayments.push({
    id: uuid(),
    sale_id: sale.id,
    amount: applied,
    payment_method: payload.paymentMethod || "Transfer",
    note: payload.note?.trim() || null,
    recorded_by: actorId,
    paid_at: new Date().toISOString(),
  });

  writeDemoDb(db);
}

export function demoOwnerDirectRestock(
  actorId: string,
  payload: {
    supplierName: string;
    notes?: string;
    items: Array<{
      variant_id: string;
      qty: number;
      unit_cost: number;
      condition: "brand_new" | "preloved";
    }>;
  }
) {
  const db = readDemoDb();
  const restockId = uuid();
  const now = new Date().toISOString();

  db.restockRequests.unshift({
    id: restockId,
    requested_by: actorId,
    supplier_name: payload.supplierName?.trim() || null,
    notes: payload.notes?.trim() || null,
    status: "completed",
    confirmed_by: actorId,
    confirmed_at: now,
    created_at: now,
  });

  for (const it of payload.items) {
    const variant = db.variants.find((v) => v.id === it.variant_id);
    if (!variant) throw new Error("Varian tidak ditemukan");
    const oldQty = variant.stock_qty;
    const oldAvg = db.variantCosts[variant.id] ?? 0;
    const newQty = oldQty + it.qty;
    const newAvg = calculateWeightedAverageCost(oldQty, oldAvg, it.qty, it.unit_cost);

    variant.stock_qty = newQty;
    db.variantCosts[variant.id] = newAvg;

    const itemId = uuid();
    db.restockItems.push({
      id: itemId,
      restock_id: restockId,
      variant_id: variant.id,
      qty: it.qty,
      condition: it.condition,
    });
    db.restockItemCosts[itemId] = {
      unit_cost: it.unit_cost,
      total_cost: it.qty * it.unit_cost,
    };

    db.stockMovements.unshift({
      id: uuid(),
      variant_id: variant.id,
      movement_type: "restock",
      qty_change: it.qty,
      stock_before: oldQty,
      stock_after: newQty,
      reference_id: restockId,
      note: `Restock ${it.condition === "preloved" ? "Preloved" : "Brand New"}${payload.supplierName ? ` dari ${payload.supplierName}` : ""}`,
      created_by: actorId,
      created_at: now,
    });
  }

  writeDemoDb(db);
  return restockId;
}

export function demoAdminRequestRestock(
  actorId: string,
  payload: {
    supplierName: string;
    notes?: string;
    items: Array<{
      variant_id: string;
      qty: number;
      condition: "brand_new" | "preloved";
    }>;
  }
) {
  const db = readDemoDb();
  const restockId = uuid();
  const now = new Date().toISOString();

  db.restockRequests.unshift({
    id: restockId,
    requested_by: actorId,
    supplier_name: payload.supplierName?.trim() || null,
    notes: payload.notes?.trim() || null,
    status: "pending_cost",
    confirmed_by: null,
    confirmed_at: null,
    created_at: now,
  });

  for (const it of payload.items) {
    db.restockItems.push({
      id: uuid(),
      restock_id: restockId,
      variant_id: it.variant_id,
      qty: it.qty,
      condition: it.condition,
    });
  }

  writeDemoDb(db);
  return restockId;
}

export function demoOwnerConfirmRestock(
  actorId: string,
  payload: {
    restockId: string;
    itemCosts: Array<{ restock_item_id: string; unit_cost: number }>;
  }
) {
  const db = readDemoDb();
  const req = db.restockRequests.find((r) => r.id === payload.restockId);
  if (!req || req.status !== "pending_cost") {
    throw new Error("Pengajuan restock tidak valid");
  }

  const now = new Date().toISOString();
  const items = db.restockItems.filter((ri) => ri.restock_id === req.id);

  for (const it of items) {
    const costEntry = payload.itemCosts.find((c) => c.restock_item_id === it.id);
    if (!costEntry || costEntry.unit_cost < 0) {
      throw new Error("Harga modal per item harus valid");
    }

    const variant = db.variants.find((v) => v.id === it.variant_id);
    if (!variant) throw new Error("Varian tidak ditemukan");

    const oldQty = variant.stock_qty;
    const oldAvg = db.variantCosts[variant.id] ?? 0;
    const newQty = oldQty + it.qty;
    const newAvg = calculateWeightedAverageCost(oldQty, oldAvg, it.qty, costEntry.unit_cost);

    variant.stock_qty = newQty;
    db.variantCosts[variant.id] = newAvg;
    db.restockItemCosts[it.id] = {
      unit_cost: costEntry.unit_cost,
      total_cost: it.qty * costEntry.unit_cost,
    };

    db.stockMovements.unshift({
      id: uuid(),
      variant_id: variant.id,
      movement_type: "restock",
      qty_change: it.qty,
      stock_before: oldQty,
      stock_after: newQty,
      reference_id: req.id,
      note: `Konfirmasi restock ${it.condition === "preloved" ? "Preloved" : "Brand New"}${req.supplier_name ? ` (${req.supplier_name})` : ""}`,
      created_by: actorId,
      created_at: now,
    });
  }

  req.status = "completed";
  req.confirmed_by = actorId;
  req.confirmed_at = now;
  writeDemoDb(db);
}

export function demoCancelRestock(actorId: string, restockId: string) {
  const db = readDemoDb();
  const req = db.restockRequests.find((r) => r.id === restockId);
  if (req && req.status === "pending_cost") {
    req.status = "cancelled";
    req.confirmed_by = actorId;
    req.confirmed_at = new Date().toISOString();
    writeDemoDb(db);
  }
}

export function demoAdjustStock(
  actorId: string,
  payload: { variantId: string; newQty: number; note: string }
) {
  const db = readDemoDb();
  const variant = db.variants.find((v) => v.id === payload.variantId);
  if (!variant) throw new Error("Varian tidak ditemukan");
  const oldQty = variant.stock_qty;
  const diff = payload.newQty - oldQty;
  if (diff === 0) return;

  variant.stock_qty = payload.newQty;
  db.stockMovements.unshift({
    id: uuid(),
    variant_id: variant.id,
    movement_type: "adjustment",
    qty_change: diff,
    stock_before: oldQty,
    stock_after: payload.newQty,
    reference_id: null,
    note: payload.note || "Koreksi stok opname",
    created_by: actorId,
    created_at: new Date().toISOString(),
  });
  writeDemoDb(db);
}

export function demoCreateStaffUser(payload: {
  fullName: string;
  email: string;
  role: UserRole;
}) {
  const db = readDemoDb();
  if (db.profiles.some((p) => p.email.toLowerCase() === payload.email.toLowerCase())) {
    throw new Error("Email sudah terdaftar");
  }
  db.profiles.push({
    id: uuid(),
    email: payload.email.trim(),
    full_name: payload.fullName.trim(),
    role: payload.role,
    is_active: true,
    created_at: new Date().toISOString(),
  });
  writeDemoDb(db);
}

export function demoToggleUserActive(userId: string, isActive: boolean) {
  const db = readDemoDb();
  const user = db.profiles.find((p) => p.id === userId);
  if (user) {
    user.is_active = isActive;
    writeDemoDb(db);
  }
}
