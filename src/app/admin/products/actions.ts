"use server";

import { revalidatePath } from "next/cache";
import { adminRepo as repo } from "@/lib/repositories";
import { requireAdmin } from "@/lib/services/require-admin";
import type { ProductStatus } from "@/lib/domain/types";

/**
 * Product actions for the owner.
 *
 * Every function here starts with `requireAdmin()`. A Server Function is
 * dispatched by the `Next-Action` header on whatever route it is called from,
 * so the /admin matcher in `proxy.ts` is not on the path of this POST, and the
 * writes below run on the service-role key with RLS bypassed.
 */

const ALLOWED_STATUSES: ProductStatus[] = ["published", "draft", "archived"];

export type ProductActionResult =
  | { ok: true }
  | { ok: false; message: string };

/**
 * Moves a product between "in your shop", "draft" and "archived".
 *
 * There is deliberately no delete. Past orders name the products they contain,
 * and a shopkeeper who removes last month's backpack would be left with orders
 * pointing at nothing. Archiving hides it from customers and keeps every fact.
 */
export async function setProductStatus(
  productId: string,
  status: ProductStatus
): Promise<ProductActionResult> {
  const refusal = await requireAdmin();
  if (refusal) return refusal;

  // This runs as a public POST, so what arrives is checked rather than trusted,
  // even though the buttons on the screen only ever send these three words.
  if (!productId || !ALLOWED_STATUSES.includes(status)) {
    return { ok: false, message: "That change could not be made. Please try again." };
  }

  const product = await repo.products.getById(productId);
  if (!product) {
    return {
      ok: false,
      message: "This product could not be found. Refresh the page and try again.",
    };
  }

  await repo.products.setStatus(productId, status);

  revalidatePath("/admin/products");
  // The shop reads the same products. Without these, an archived product would
  // keep showing to customers on a page the owner thinks they have taken down.
  revalidatePath(`/products/${product.slug}`);
  revalidatePath("/shop");

  return { ok: true };
}
