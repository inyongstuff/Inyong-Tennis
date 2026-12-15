export type UserRole = "owner" | "admin";

export type PaymentStatus = "paid" | "partial" | "unpaid";

export type MovementType = "restock" | "sale" | "adjustment" | "initial_import";

export type RestockStatus = "pending_cost" | "completed" | "cancelled";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
}

export interface Brand {
  id: string;
  name: string;
}

export interface ProductVariantView {
  id: string;
  product_id: string;
  sku: string | null;
  variant_name: string;
  stock_qty: number;
  min_stock_threshold: number;
  selling_price: number;
  condition: RestockCondition;
  is_active: boolean;
  /** Hanya terisi jika pengguna adalah Owner */
  avg_cost_price?: number | null;
}

export interface ProductWithVariants {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  category_id: string | null;
  brand_id: string | null;
  category: Category | null;
  brand: Brand | null;
  variants: ProductVariantView[];
  created_at: string;
}

export interface SaleItemView {
  id: string;
  sale_id: string;
  item_type: "product" | "service";
  variant_id: string | null;
  item_name: string;
  qty: number;
  unit_price: number;
  subtotal: number;
  /** Hanya terisi untuk Owner */
  unit_cost_snapshot?: number | null;
}

export interface SalePaymentView {
  id: string;
  sale_id: string;
  amount: number;
  payment_method: string;
  note: string | null;
  paid_at: string;
}

export interface SaleView {
  id: string;
  invoice_no: string;
  customer_name: string;
  payment_method: string;
  payment_status: PaymentStatus;
  total_amount: number;
  paid_amount: number;
  notes: string | null;
  created_by: string;
  creator_name?: string;
  created_at: string;
  items: SaleItemView[];
  payments?: SalePaymentView[];
}

export interface RestockItemView {
  id: string;
  restock_id: string;
  variant_id: string;
  qty: number;
  condition: RestockCondition;
  product_name: string;
  variant_name: string;
  current_stock: number;
  /** Hanya untuk Owner */
  unit_cost?: number | null;
  total_cost?: number | null;
}

export type RestockCondition = "brand_new" | "preloved";

export interface RestockRequestView {
  id: string;
  supplier_name: string | null;
  notes: string | null;
  status: RestockStatus;
  requested_by: string;
  requester_name?: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  items: RestockItemView[];
}

export interface StockMovementView {
  id: string;
  variant_id: string;
  product_name: string;
  variant_name: string;
  movement_type: MovementType;
  qty_change: number;
  stock_before: number;
  stock_after: number;
  note: string | null;
  actor_name: string;
  created_at: string;
}
