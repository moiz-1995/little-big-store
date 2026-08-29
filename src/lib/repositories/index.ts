import { mockRepositories } from "./mock";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  supabaseProductRepository,
  supabaseAdminProductRepository,
  supabaseCategoryRepository,
  supabaseCollectionRepository,
} from "./supabase-catalog";
import { supabaseOrders, supabaseCustomers, supabaseDiscounts } from "./supabase-commerce";
import type { Repositories } from "./types";

/**
 * Composition root.
 *
 * TWO REPOSITORIES, NOT ONE, and the difference is a real security boundary.
 *
 * `repo` is what the storefront gets: the anon key, published products only,
 * and a product select that deliberately does not carry the `product_costs`
 * embed. `adminRepo` is what the admin gets: drafts, archived items, and the
 * owner's margins.
 *
 * Handing the admin the public `repo` is not merely a missing feature — it
 * destroys data. `existing.costPrice` comes back `undefined`, the save payload
 * carries `cost_price: null`, and `0004_save_product.sql` reads that as an
 * instruction to delete the row from `product_costs`. The owner's margin would
 * be silently wiped the first time anyone edited a product. So admin routes
 * import `adminRepo`; nothing else may.
 *
 * With no Supabase project configured both point at the same in-memory mock,
 * which is exactly Phase 1 behaviour — the shop runs offline, and the seam
 * costs nothing until there is something behind it.
 */
const supabaseRepositories: Repositories = {
  products: supabaseProductRepository,
  categories: supabaseCategoryRepository,
  collections: supabaseCollectionRepository,
  orders: supabaseOrders,
  customers: supabaseCustomers,
  discounts: supabaseDiscounts,
};

const supabaseAdminRepositories: Repositories = {
  ...supabaseRepositories,
  products: supabaseAdminProductRepository,
};

/** The storefront. Anon key, published only, no cost prices. */
export const repo: Repositories = isSupabaseConfigured ? supabaseRepositories : mockRepositories;

/**
 * The admin. Drafts, archived items and cost prices.
 *
 * Every caller of this must already have proved the visitor is an admin —
 * `requireAdmin()` in a Server Action, or the proxy for a page. Importing it
 * does not authorise anything.
 */
export const adminRepo: Repositories = isSupabaseConfigured
  ? supabaseAdminRepositories
  : mockRepositories;

export type { Repositories } from "./types";
