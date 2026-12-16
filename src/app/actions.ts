"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEMO_ROLE_COOKIE, requireActiveStaff, requireOwner } from "@/lib/auth";
import { createServerSupabaseClient, createServiceRoleClient } from "@/lib/supabase/server";
import { getActiveDeviceCounts } from "@/lib/device-sessions";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { calculateWeightedAverageCost } from "@/lib/format";
import type { ParsedNoteRow } from "@/lib/notes-parser";
import {
  demoAdjustStock,
  demoAdminRequestRestock,
  demoArchiveProduct,
  demoCancelRestock,
  demoCreateBrand,
  demoCreateCategory,
  demoCreateSale,
  demoCreateStaffUser,
  demoImportNotesBatch,
  demoOwnerConfirmRestock,
  demoOwnerDirectRestock,
  demoRecordSalePayment,
  demoSaveProductWithVariants,
  demoToggleUserActive,
  resetDemoDb,
} from "@/lib/demo-store";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function revalidateAll() {
  revalidatePath("/dashboard");
  revalidatePath("/katalog");
  revalidatePath("/penjualan");
  revalidatePath("/restock");
  revalidatePath("/pengguna");
}

export async function loginDemoAction(role: "owner" | "admin") {
  const cookieStore = await cookies();
  cookieStore.set(DEMO_ROLE_COOKIE, role, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
  });
  revalidateAll();
  redirect(role === "owner" ? "/dashboard" : "/katalog");
}

export async function logoutDemoAction() {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_ROLE_COOKIE);
  redirect("/login");
}

const DEVICE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateDeviceId(deviceId: string) {
  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    throw new Error("ID perangkat tidak valid");
  }
}

export async function registerDeviceSessionAction(deviceId: string) {
  await requireActiveStaff();
  validateDeviceId(deviceId);
  if (!isSupabaseConfigured()) return;

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { data, error } = await supabase.rpc("rpc_login_device_session", {
    p_device_id: deviceId,
  });
  if (error) throw new Error(`Gagal mendaftarkan sesi perangkat: ${error.message}`);
  return Boolean(data);
}

export async function updateDeviceSessionAction(deviceId: string) {
  await requireActiveStaff();
  validateDeviceId(deviceId);
  if (!isSupabaseConfigured()) return;

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { data, error } = await supabase.rpc("rpc_touch_device_session", {
    p_device_id: deviceId,
  });
  if (error) throw new Error(`Gagal memperbarui sesi perangkat: ${error.message}`);
  return Boolean(data);
}

export async function endDeviceSessionAction(deviceId: string) {
  const profile = await requireActiveStaff();
  validateDeviceId(deviceId);
  if (!isSupabaseConfigured()) return;

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { error } = await supabase
    .from("user_device_sessions")
    .delete()
    .eq("user_id", profile.id)
    .eq("device_id", deviceId);
  if (error) throw new Error(`Gagal mengakhiri sesi perangkat: ${error.message}`);
}

export async function getActiveDeviceCountsAction() {
  await requireOwner();
  if (!isSupabaseConfigured()) return {};

  return getActiveDeviceCounts();
}

export async function resetDemoDataAction() {
  if (!isSupabaseConfigured()) {
    resetDemoDb();
    revalidateAll();
  }
}

export async function createCategoryAction(name: string) {
  await requireOwner();
  if (!isSupabaseConfigured()) {
    demoCreateCategory(name);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const clean = name.trim();
  if (!clean) throw new Error("Nama kategori wajib diisi");

  const { error } = await supabase.from("categories").insert({
    name: clean,
    slug: slugify(clean),
    sort_order: 99,
  });
  if (error) throw new Error(error.message);
  revalidateAll();
}

export async function createBrandAction(name: string) {
  await requireOwner();
  if (!isSupabaseConfigured()) {
    demoCreateBrand(name);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const clean = name.trim();
  if (!clean) throw new Error("Nama brand wajib diisi");

  const { error } = await supabase.from("brands").insert({ name: clean });
  if (error) throw new Error(error.message);
  revalidateAll();
}

export interface SaveProductInput {
  productId?: string;
  name: string;
  categoryId: string | null;
  brandId: string | null;
  description?: string;
  variants: Array<{
    id?: string;
    variantName: string;
    sku?: string;
    stockQty: number;
    minStockThreshold: number;
    sellingPrice: number;
    avgCostPrice: number;
    condition: "brand_new" | "preloved";
  }>;
}

export async function saveProductWithVariantsAction(input: SaveProductInput) {
  const owner = await requireOwner();
  if (!isSupabaseConfigured()) {
    demoSaveProductWithVariants(owner.id, input);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const cleanName = input.name.trim();
  if (!cleanName) throw new Error("Nama produk wajib diisi");
  if (!input.variants.length) throw new Error("Minimal harus ada 1 varian");

  let productId = input.productId;

  if (productId) {
    const { error } = await supabase
      .from("products")
      .update({
        name: cleanName,
        category_id: input.categoryId || null,
        brand_id: input.brandId || null,
        description: input.description?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", productId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await supabase
      .from("products")
      .insert({
        name: cleanName,
        category_id: input.categoryId || null,
        brand_id: input.brandId || null,
        description: input.description?.trim() || null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    productId = data.id;
  }

  for (const v of input.variants) {
    const vName = v.variantName.trim() || "Standard";
    if (v.id) {
      const { data: existing } = await supabase
        .from("product_variants")
        .select("stock_qty")
        .eq("id", v.id)
        .single();

      const oldQty = Number(existing?.stock_qty ?? 0);
      const newQty = Math.max(0, Math.round(v.stockQty));

      const { error: updErr } = await supabase
        .from("product_variants")
        .update({
          variant_name: vName,
          sku: v.sku?.trim() || null,
          stock_qty: newQty,
          min_stock_threshold: Math.max(0, Math.round(v.minStockThreshold)),
          selling_price: Math.max(0, Math.round(v.sellingPrice)),
          condition: v.condition,
          updated_at: new Date().toISOString(),
        })
        .eq("id", v.id);
      if (updErr) throw new Error(updErr.message);

      const { error: costErr } = await supabase.from("variant_costs").upsert({
        variant_id: v.id,
        avg_cost_price: Math.max(0, Math.round(v.avgCostPrice)),
        updated_at: new Date().toISOString(),
      });
      if (costErr) throw new Error(costErr.message);

      if (oldQty !== newQty) {
        await supabase.from("stock_movements").insert({
          variant_id: v.id,
          movement_type: "adjustment",
          qty_change: newQty - oldQty,
          stock_before: oldQty,
          stock_after: newQty,
          note: "Update produk/varian oleh Owner",
          created_by: owner.id,
        });
      }
    } else {
      const initQty = Math.max(0, Math.round(v.stockQty));
      const { data: createdVar, error: insErr } = await supabase
        .from("product_variants")
        .insert({
          product_id: productId,
          variant_name: vName,
          sku: v.sku?.trim() || null,
          stock_qty: initQty,
          min_stock_threshold: Math.max(0, Math.round(v.minStockThreshold)),
          selling_price: Math.max(0, Math.round(v.sellingPrice)),
          condition: v.condition,
        })
        .select("id")
        .single();
      if (insErr) throw new Error(insErr.message);

      const { error: costErr } = await supabase.from("variant_costs").upsert({
        variant_id: createdVar.id,
        avg_cost_price: Math.max(0, Math.round(v.avgCostPrice)),
        updated_at: new Date().toISOString(),
      });
      if (costErr) throw new Error(costErr.message);

      if (initQty > 0) {
        await supabase.from("stock_movements").insert({
          variant_id: createdVar.id,
          movement_type: "initial_import",
          qty_change: initQty,
          stock_before: 0,
          stock_after: initQty,
          note: "Stok awal produk baru",
          created_by: owner.id,
        });
      }
    }
  }

  revalidateAll();
}

export async function archiveProductAction(productId: string) {
  await requireOwner();
  if (!isSupabaseConfigured()) {
    demoArchiveProduct(productId);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { error } = await supabase
    .from("products")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", productId);
  if (error) throw new Error(error.message);

  await supabase
    .from("product_variants")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("product_id", productId);

  revalidateAll();
}

export async function importNotesBatchAction(rows: ParsedNoteRow[]) {
  const owner = await requireOwner();
  if (!isSupabaseConfigured()) {
    const res = demoImportNotesBatch(owner.id, rows);
    revalidateAll();
    return res;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");
  if (!rows.length) throw new Error("Tidak ada baris yang dipilih untuk diimpor");

  const [
    { data: existingCats },
    { data: existingBrands },
    { data: existingProducts },
    { data: existingVariants },
    { data: existingCosts },
  ] = await Promise.all([
    supabase.from("categories").select("id, name"),
    supabase.from("brands").select("id, name"),
    supabase.from("products").select("id, name").eq("is_active", true),
    supabase
      .from("product_variants")
      .select("id, product_id, variant_name, stock_qty")
      .eq("is_active", true),
    supabase.from("variant_costs").select("variant_id, avg_cost_price"),
  ]);

  const catMap = new Map<string, string>();
  for (const c of existingCats ?? []) catMap.set(c.name.toLowerCase(), c.id);

  const brandMap = new Map<string, string>();
  for (const b of existingBrands ?? []) brandMap.set(b.name.toLowerCase(), b.id);

  const productMap = new Map<string, string>();
  for (const p of existingProducts ?? []) productMap.set(p.name.toLowerCase(), p.id);

  const costMap = new Map<string, number>();
  for (const vc of existingCosts ?? []) costMap.set(vc.variant_id, Number(vc.avg_cost_price));

  const variantMap = new Map<string, { id: string; stock_qty: number }>();
  for (const v of existingVariants ?? []) {
    variantMap.set(`${v.product_id}||${v.variant_name.toLowerCase()}`, {
      id: v.id,
      stock_qty: Number(v.stock_qty),
    });
  }

  let importedCount = 0;

  for (const row of rows) {
    const cleanCat = row.categoryName.trim() || "Lainnya";
    let categoryId = catMap.get(cleanCat.toLowerCase());
    if (!categoryId) {
      const { data: newCat, error } = await supabase
        .from("categories")
        .insert({ name: cleanCat, slug: slugify(cleanCat), sort_order: 50 })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      const newCategoryId = newCat.id as string;
      categoryId = newCategoryId;
      catMap.set(cleanCat.toLowerCase(), newCategoryId);
    }

    const cleanBrand = row.brandName.trim() || "Lainnya";
    let brandId = brandMap.get(cleanBrand.toLowerCase());
    if (!brandId) {
      const { data: newBrand, error } = await supabase
        .from("brands")
        .insert({ name: cleanBrand })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      const newBrandId = newBrand.id as string;
      brandId = newBrandId;
      brandMap.set(cleanBrand.toLowerCase(), newBrandId);
    }

    const cleanProd = row.productName.trim();
    let productId = productMap.get(cleanProd.toLowerCase());
    if (!productId) {
      const { data: newProd, error } = await supabase
        .from("products")
        .insert({ name: cleanProd, category_id: categoryId, brand_id: brandId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      const newProductId = newProd.id as string;
      productId = newProductId;
      productMap.set(cleanProd.toLowerCase(), newProductId);
    }

    const cleanVar = row.variantName.trim() || "Standard";
    const varKey = `${productId}||${cleanVar.toLowerCase()}`;
    const existingVar = variantMap.get(varKey);

    if (existingVar) {
      const oldQty = existingVar.stock_qty;
      const oldCost = costMap.get(existingVar.id) ?? 0;
      const newQty = oldQty + Math.max(0, row.qty);
      const newAvgCost = calculateWeightedAverageCost(oldQty, oldCost, row.qty, row.costPrice);

      const { error: uErr } = await supabase
        .from("product_variants")
        .update({
          stock_qty: newQty,
          selling_price: Math.max(0, Math.round(row.sellingPrice)),
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingVar.id);
      if (uErr) throw new Error(uErr.message);

      await supabase.from("variant_costs").upsert({
        variant_id: existingVar.id,
        avg_cost_price: newAvgCost,
        updated_at: new Date().toISOString(),
      });

      if (row.qty > 0) {
        await supabase.from("stock_movements").insert({
          variant_id: existingVar.id,
          movement_type: "initial_import",
          qty_change: row.qty,
          stock_before: oldQty,
          stock_after: newQty,
          note: "Import dari Notes (digabung WAC)",
          created_by: owner.id,
        });
      }

      existingVar.stock_qty = newQty;
      costMap.set(existingVar.id, newAvgCost);
    } else {
      const initQty = Math.max(0, Math.round(row.qty));
      const { data: createdVar, error: vErr } = await supabase
        .from("product_variants")
        .insert({
          product_id: productId,
          variant_name: cleanVar,
          stock_qty: initQty,
          min_stock_threshold: 1,
          selling_price: Math.max(0, Math.round(row.sellingPrice)),
        })
        .select("id")
        .single();
      if (vErr) throw new Error(vErr.message);

      await supabase.from("variant_costs").upsert({
        variant_id: createdVar.id,
        avg_cost_price: Math.max(0, Math.round(row.costPrice)),
        updated_at: new Date().toISOString(),
      });

      if (initQty > 0) {
        await supabase.from("stock_movements").insert({
          variant_id: createdVar.id,
          movement_type: "initial_import",
          qty_change: initQty,
          stock_before: 0,
          stock_after: initQty,
          note: "Import dari Notes",
          created_by: owner.id,
        });
      }

      variantMap.set(varKey, { id: createdVar.id, stock_qty: initQty });
      costMap.set(createdVar.id, Math.round(row.costPrice));
    }

    importedCount += 1;
  }

  revalidateAll();
  return { importedCount };
}

export async function createSaleAction(payload: {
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
}) {
  const staff = await requireActiveStaff();
  if (!isSupabaseConfigured()) {
    const id = demoCreateSale(staff.id, payload);
    revalidateAll();
    return id;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { data, error } = await supabase.rpc("rpc_create_sale", {
    p_customer_name: payload.customerName,
    p_payment_method: payload.paymentMethod,
    p_paid_amount: Math.max(0, Math.round(payload.paidAmount)),
    p_notes: payload.notes ?? "",
    p_items: payload.items,
  });

  if (error) throw new Error(error.message);
  revalidateAll();
  return data;
}

export async function recordSalePaymentAction(payload: {
  saleId: string;
  amount: number;
  paymentMethod: string;
  note?: string;
}) {
  const staff = await requireActiveStaff();
  if (!isSupabaseConfigured()) {
    demoRecordSalePayment(staff.id, payload);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { error } = await supabase.rpc("rpc_record_sale_payment", {
    p_sale_id: payload.saleId,
    p_amount: Math.round(payload.amount),
    p_payment_method: payload.paymentMethod,
    p_note: payload.note ?? "",
  });

  if (error) throw new Error(error.message);
  revalidateAll();
}

export async function ownerDirectRestockAction(payload: {
  supplierName: string;
  notes?: string;
  items: Array<{
    variant_id: string;
    qty: number;
    unit_cost: number;
    condition: "brand_new" | "preloved";
  }>;
}) {
  const owner = await requireOwner();
  if (!isSupabaseConfigured()) {
    const id = demoOwnerDirectRestock(owner.id, payload);
    revalidateAll();
    return id;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { data, error } = await supabase.rpc("rpc_owner_direct_restock", {
    p_supplier_name: payload.supplierName,
    p_notes: payload.notes ?? "",
    p_items: payload.items,
  });

  if (error) throw new Error(error.message);
  revalidateAll();
  return data;
}

export async function adminRequestRestockAction(payload: {
  supplierName: string;
  notes?: string;
  items: Array<{
    variant_id: string;
    qty: number;
    condition: "brand_new" | "preloved";
  }>;
}) {
  const staff = await requireActiveStaff();
  if (!isSupabaseConfigured()) {
    const id = demoAdminRequestRestock(staff.id, payload);
    revalidateAll();
    return id;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { data, error } = await supabase.rpc("rpc_admin_request_restock", {
    p_supplier_name: payload.supplierName,
    p_notes: payload.notes ?? "",
    p_items: payload.items,
  });

  if (error) throw new Error(error.message);
  revalidateAll();
  return data;
}

export async function ownerConfirmRestockAction(payload: {
  restockId: string;
  itemCosts: Array<{ restock_item_id: string; unit_cost: number }>;
}) {
  const owner = await requireOwner();
  if (!isSupabaseConfigured()) {
    demoOwnerConfirmRestock(owner.id, payload);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { error } = await supabase.rpc("rpc_owner_confirm_restock", {
    p_restock_id: payload.restockId,
    p_item_costs: payload.itemCosts,
  });

  if (error) throw new Error(error.message);
  revalidateAll();
}

export async function cancelRestockRequestAction(restockId: string) {
  const owner = await requireOwner();
  if (!isSupabaseConfigured()) {
    demoCancelRestock(owner.id, restockId);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { error } = await supabase.rpc("rpc_cancel_restock", {
    p_restock_id: restockId,
  });

  if (error) throw new Error(error.message);
  revalidateAll();
}

export async function adjustStockAction(payload: {
  variantId: string;
  newQty: number;
  note: string;
}) {
  const staff = await requireActiveStaff();
  if (!isSupabaseConfigured()) {
    demoAdjustStock(staff.id, payload);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { error } = await supabase.rpc("rpc_adjust_stock", {
    p_variant_id: payload.variantId,
    p_new_qty: Math.max(0, Math.round(payload.newQty)),
    p_note: payload.note,
  });

  if (error) throw new Error(error.message);
  revalidateAll();
}

export async function createStaffUserAction(payload: {
  fullName: string;
  email: string;
  password: string;
  role: "owner" | "admin";
}) {
  await requireOwner();
  if (!isSupabaseConfigured()) {
    demoCreateStaffUser({
      fullName: payload.fullName,
      email: payload.email,
      role: payload.role,
    });
    revalidateAll();
    return;
  }

  const adminClient = createServiceRoleClient();
  if (!adminClient) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY belum diisi di .env.local atau Environment Variables Vercel."
    );
  }

  const { data: created, error: authErr } = await adminClient.auth.admin.createUser({
    email: payload.email.trim(),
    password: payload.password,
    email_confirm: true,
  });

  if (authErr || !created.user) {
    throw new Error(authErr?.message ?? "Gagal membuat user di Supabase Auth");
  }

  const { error: profErr } = await adminClient.from("profiles").insert({
    id: created.user.id,
    email: payload.email.trim(),
    full_name: payload.fullName.trim(),
    role: payload.role,
    is_active: true,
  });

  if (profErr) {
    throw new Error(profErr.message);
  }

  revalidateAll();
}

export async function toggleUserActiveAction(userId: string, isActive: boolean) {
  const owner = await requireOwner();
  if (owner.id === userId) {
    throw new Error("Anda tidak dapat menonaktifkan akun Anda sendiri");
  }

  if (!isSupabaseConfigured()) {
    demoToggleUserActive(userId, isActive);
    revalidateAll();
    return;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const { error } = await supabase
    .from("profiles")
    .update({ is_active: isActive })
    .eq("id", userId);

  if (error) throw new Error(error.message);
  revalidateAll();
}
