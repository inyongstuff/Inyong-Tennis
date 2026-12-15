import { createServerSupabaseClient } from "./supabase/server";
import { isSupabaseConfigured } from "./supabase/env";
import {
  demoGetCatalogData,
  demoGetNavBadges,
  demoGetRestockAndMovements,
  demoGetSalesData,
  readDemoDb,
} from "./demo-store";
import type {
  Brand,
  Category,
  ProductVariantView,
  ProductWithVariants,
  RestockRequestView,
  SaleView,
  StockMovementView,
  UserProfile,
  UserRole,
} from "@/types/database";

export async function getNavBadges(role: UserRole): Promise<{
  lowStockCount: number;
  pendingRestockCount: number;
}> {
  if (!isSupabaseConfigured()) {
    return demoGetNavBadges(role);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { lowStockCount: 0, pendingRestockCount: 0 };

  const { data: variants } = await supabase
    .from("product_variants")
    .select("stock_qty, min_stock_threshold, is_active")
    .eq("is_active", true);

  const lowStockCount = (variants ?? []).filter(
    (v) => v.stock_qty <= v.min_stock_threshold
  ).length;

  let pendingRestockCount = 0;
  if (role === "owner") {
    const { count } = await supabase
      .from("restock_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_cost");
    pendingRestockCount = count ?? 0;
  }

  return { lowStockCount, pendingRestockCount };
}

export async function getCatalogData(role: UserRole): Promise<{
  categories: Category[];
  brands: Brand[];
  products: ProductWithVariants[];
}> {
  if (!isSupabaseConfigured()) {
    return demoGetCatalogData(role);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { categories: [], brands: [], products: [] };

  const [{ data: categories }, { data: brands }, { data: products }, { data: variants }] =
    await Promise.all([
      supabase.from("categories").select("*").order("sort_order", { ascending: true }),
      supabase.from("brands").select("*").order("name", { ascending: true }),
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      supabase
        .from("product_variants")
        .select("*")
        .eq("is_active", true)
        .order("variant_name", { ascending: true }),
    ]);

  // ONLY query cost table when role === 'owner'
  const costMap = new Map<string, number>();
  if (role === "owner") {
    const { data: costs } = await supabase
      .from("variant_costs")
      .select("variant_id, avg_cost_price");
    for (const row of costs ?? []) {
      costMap.set(row.variant_id, Number(row.avg_cost_price ?? 0));
    }
  }

  const categoryMap = new Map<string, Category>();
  for (const c of categories ?? []) categoryMap.set(c.id, c as Category);

  const brandMap = new Map<string, Brand>();
  for (const b of brands ?? []) brandMap.set(b.id, b as Brand);

  const variantsByProduct = new Map<string, ProductVariantView[]>();
  for (const v of variants ?? []) {
    const view: ProductVariantView = {
      id: v.id,
      product_id: v.product_id,
      sku: v.sku,
      variant_name: v.variant_name,
      stock_qty: Number(v.stock_qty),
      min_stock_threshold: Number(v.min_stock_threshold),
      selling_price: Number(v.selling_price),
      condition: v.condition ?? "brand_new",
      is_active: Boolean(v.is_active),
      ...(role === "owner" ? { avg_cost_price: costMap.get(v.id) ?? 0 } : {}),
    };
    const arr = variantsByProduct.get(v.product_id) ?? [];
    arr.push(view);
    variantsByProduct.set(v.product_id, arr);
  }

  const productViews: ProductWithVariants[] = (products ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    is_active: Boolean(p.is_active),
    category_id: p.category_id,
    brand_id: p.brand_id,
    category: p.category_id ? (categoryMap.get(p.category_id) ?? null) : null,
    brand: p.brand_id ? (brandMap.get(p.brand_id) ?? null) : null,
    variants: variantsByProduct.get(p.id) ?? [],
    created_at: p.created_at,
  }));

  return {
    categories: (categories ?? []) as Category[],
    brands: (brands ?? []) as Brand[],
    products: productViews,
  };
}

export async function getSalesData(role: UserRole): Promise<SaleView[]> {
  if (!isSupabaseConfigured()) {
    return demoGetSalesData(role);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];

  const [{ data: sales }, { data: items }, { data: payments }, { data: profiles }] =
    await Promise.all([
      supabase
        .from("sales")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(150),
      supabase.from("sale_items").select("*"),
      supabase
        .from("sale_payments")
        .select("*")
        .order("paid_at", { ascending: true }),
      supabase.from("profiles").select("id, full_name"),
    ]);

  const costMap = new Map<string, number>();
  if (role === "owner") {
    const { data: itemCosts } = await supabase
      .from("sale_item_costs")
      .select("sale_item_id, unit_cost_snapshot");
    for (const c of itemCosts ?? []) {
      costMap.set(c.sale_item_id, Number(c.unit_cost_snapshot ?? 0));
    }
  }

  const profileMap = new Map<string, string>();
  for (const pr of profiles ?? []) profileMap.set(pr.id, pr.full_name);

  const itemsBySale = new Map<string, SaleView["items"]>();
  for (const it of items ?? []) {
    const arr = itemsBySale.get(it.sale_id) ?? [];
    arr.push({
      id: it.id,
      sale_id: it.sale_id,
      item_type: it.item_type,
      variant_id: it.variant_id,
      item_name: it.item_name,
      qty: Number(it.qty),
      unit_price: Number(it.unit_price),
      subtotal: Number(it.subtotal),
      ...(role === "owner" ? { unit_cost_snapshot: costMap.get(it.id) ?? 0 } : {}),
    });
    itemsBySale.set(it.sale_id, arr);
  }

  const paymentsBySale = new Map<string, NonNullable<SaleView["payments"]>>();
  for (const pm of payments ?? []) {
    const arr = paymentsBySale.get(pm.sale_id) ?? [];
    arr.push({
      id: pm.id,
      sale_id: pm.sale_id,
      amount: Number(pm.amount),
      payment_method: pm.payment_method,
      note: pm.note,
      paid_at: pm.paid_at,
    });
    paymentsBySale.set(pm.sale_id, arr);
  }

  return (sales ?? []).map((s) => ({
    id: s.id,
    invoice_no: s.invoice_no,
    customer_name: s.customer_name,
    payment_method: s.payment_method,
    payment_status: s.payment_status,
    total_amount: Number(s.total_amount),
    paid_amount: Number(s.paid_amount),
    notes: s.notes,
    created_by: s.created_by,
    creator_name: profileMap.get(s.created_by) ?? "Staf",
    created_at: s.created_at,
    items: itemsBySale.get(s.id) ?? [],
    payments: paymentsBySale.get(s.id) ?? [],
  }));
}

export async function getRestockAndMovementData(role: UserRole): Promise<{
  requests: RestockRequestView[];
  movements: StockMovementView[];
}> {
  if (!isSupabaseConfigured()) {
    return demoGetRestockAndMovements(role);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { requests: [], movements: [] };

  const [
    { data: requests },
    { data: rItems },
    { data: variants },
    { data: products },
    { data: profiles },
    { data: movements },
  ] = await Promise.all([
    supabase
      .from("restock_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("restock_items").select("*"),
    supabase.from("product_variants").select("id, product_id, variant_name, stock_qty"),
    supabase.from("products").select("id, name"),
    supabase.from("profiles").select("id, full_name"),
    supabase
      .from("stock_movements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150),
  ]);

  const itemCostMap = new Map<string, { unit_cost: number; total_cost: number }>();
  if (role === "owner") {
    const { data: costs } = await supabase.from("restock_item_costs").select("*");
    for (const c of costs ?? []) {
      itemCostMap.set(c.restock_item_id, {
        unit_cost: Number(c.unit_cost),
        total_cost: Number(c.total_cost),
      });
    }
  }

  const productMap = new Map<string, string>();
  for (const p of products ?? []) productMap.set(p.id, p.name);

  const variantMap = new Map<
    string,
    { product_name: string; variant_name: string; stock_qty: number }
  >();
  for (const v of variants ?? []) {
    variantMap.set(v.id, {
      product_name: productMap.get(v.product_id) ?? "Produk",
      variant_name: v.variant_name,
      stock_qty: Number(v.stock_qty),
    });
  }

  const profileMap = new Map<string, string>();
  for (const pr of profiles ?? []) profileMap.set(pr.id, pr.full_name);

  const itemsByReq = new Map<string, RestockRequestView["items"]>();
  for (const ri of rItems ?? []) {
    const vInfo = variantMap.get(ri.variant_id);
    const costInfo = itemCostMap.get(ri.id);
    const arr = itemsByReq.get(ri.restock_id) ?? [];
    arr.push({
      id: ri.id,
      restock_id: ri.restock_id,
      variant_id: ri.variant_id,
      qty: Number(ri.qty),
      condition: ri.condition ?? "brand_new",
      product_name: vInfo?.product_name ?? "Produk",
      variant_name: vInfo?.variant_name ?? "-",
      current_stock: vInfo?.stock_qty ?? 0,
      ...(role === "owner" && costInfo
        ? { unit_cost: costInfo.unit_cost, total_cost: costInfo.total_cost }
        : {}),
    });
    itemsByReq.set(ri.restock_id, arr);
  }

  const requestViews: RestockRequestView[] = (requests ?? []).map((r) => ({
    id: r.id,
    supplier_name: r.supplier_name,
    notes: r.notes,
    status: r.status,
    requested_by: r.requested_by,
    requester_name: profileMap.get(r.requested_by) ?? "Staf",
    confirmed_by: r.confirmed_by,
    confirmed_at: r.confirmed_at,
    created_at: r.created_at,
    items: itemsByReq.get(r.id) ?? [],
  }));

  const movementViews: StockMovementView[] = (movements ?? []).map((m) => {
    const vInfo = variantMap.get(m.variant_id);
    return {
      id: m.id,
      variant_id: m.variant_id,
      product_name: vInfo?.product_name ?? "Produk",
      variant_name: vInfo?.variant_name ?? "-",
      movement_type: m.movement_type,
      qty_change: Number(m.qty_change),
      stock_before: Number(m.stock_before),
      stock_after: Number(m.stock_after),
      note: m.note,
      actor_name: profileMap.get(m.created_by) ?? "Staf",
      created_at: m.created_at,
    };
  });

  return { requests: requestViews, movements: movementViews };
}

export async function getOwnerDashboardData() {
  const [{ products }, sales] = await Promise.all([
    getCatalogData("owner"),
    getSalesData("owner"),
  ]);

  let totalUnitsInStock = 0;
  let embeddedCapital = 0;
  let expectedStockRevenue = 0;

  const categoryTotals = new Map<
    string,
    {
      categoryName: string;
      units: number;
      embeddedCapital: number;
      expectedRevenue: number;
      expectedProfit: number;
    }
  >();

  const lowStockItems: Array<{
    variantId: string;
    productName: string;
    variantName: string;
    categoryName: string;
    stockQty: number;
    minThreshold: number;
    sellingPrice: number;
    avgCostPrice: number;
  }> = [];

  for (const product of products) {
    const catName = product.category?.name ?? "Lainnya";
    const catBucket = categoryTotals.get(catName) ?? {
      categoryName: catName,
      units: 0,
      embeddedCapital: 0,
      expectedRevenue: 0,
      expectedProfit: 0,
    };

    for (const v of product.variants) {
      const qty = v.stock_qty;
      const cost = v.avg_cost_price ?? 0;
      const sell = v.selling_price;

      const cap = qty * cost;
      const rev = qty * sell;

      totalUnitsInStock += qty;
      embeddedCapital += cap;
      expectedStockRevenue += rev;

      catBucket.units += qty;
      catBucket.embeddedCapital += cap;
      catBucket.expectedRevenue += rev;
      catBucket.expectedProfit += rev - cap;

      if (qty <= v.min_stock_threshold) {
        lowStockItems.push({
          variantId: v.id,
          productName: product.name,
          variantName: v.variant_name,
          categoryName: catName,
          stockQty: qty,
          minThreshold: v.min_stock_threshold,
          sellingPrice: sell,
          avgCostPrice: cost,
        });
      }
    }

    categoryTotals.set(catName, catBucket);
  }

  const expectedStockProfit = expectedStockRevenue - embeddedCapital;
  const expectedStockMarginPct =
    expectedStockRevenue > 0
      ? Math.round((expectedStockProfit / expectedStockRevenue) * 1000) / 10
      : 0;

  let totalSalesBilled = 0;
  let totalPaidReceived = 0;
  let totalReceivables = 0;
  let totalRealizedGrossProfit = 0;

  for (const sale of sales) {
    totalSalesBilled += sale.total_amount;
    totalPaidReceived += sale.paid_amount;
    totalReceivables += Math.max(0, sale.total_amount - sale.paid_amount);

    for (const item of sale.items) {
      const unitCost = item.unit_cost_snapshot ?? 0;
      totalRealizedGrossProfit += (item.unit_price - unitCost) * item.qty;
    }
  }

  const totalExpectedMoney = totalPaidReceived + totalReceivables + expectedStockRevenue;

  return {
    totalUnitsInStock,
    embeddedCapital,
    expectedStockRevenue,
    expectedStockProfit,
    expectedStockMarginPct,
    totalSalesBilled,
    totalPaidReceived,
    totalReceivables,
    totalRealizedGrossProfit,
    totalExpectedMoney,
    categoryBreakdown: Array.from(categoryTotals.values()).sort(
      (a, b) => b.expectedRevenue - a.expectedRevenue
    ),
    lowStockItems: lowStockItems.sort((a, b) => a.stockQty - b.stockQty),
    recentSales: sales.slice(0, 8),
    unpaidSales: sales.filter((s) => s.payment_status !== "paid"),
  };
}

export async function getAllProfiles(): Promise<UserProfile[]> {
  if (!isSupabaseConfigured()) {
    return readDemoDb().profiles;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: true });
  return (data ?? []) as UserProfile[];
}
