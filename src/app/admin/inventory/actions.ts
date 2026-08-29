"use server";

import { revalidatePath } from "next/cache";
import { adminRepo as repo } from "@/lib/repositories";
import { requireAdmin } from "@/lib/services/require-admin";

/**
 * Saving stock counts.
 *
 * The Stock screen stages every edit on the owner's phone and sends the whole
 * batch here in one go, so a mis-tap on a [+] button can never write to the
 * shop on its own.
 *
 * `requireAdmin()` comes first regardless: this POST is reachable from any
 * route, `proxy.ts` never sees it, and the write below goes through the
 * service-role client that no RLS policy constrains.
 */

/** One row the owner changed on the Stock screen. */
export interface StockChange {
  productId: string;
  variantId: string;
  stock: number;
}

export interface SaveStockResult {
  ok: boolean;
  /** How many rows were actually written. */
  saved: number;
  /** Rows that were sent but could not be written. */
  skipped: number;
  /** Ready to put on screen, in the owner's words. */
  message: string;
}

/** Nobody counts a shelf past this, and a stuck key should not become 900,000. */
const MAX_STOCK = 9999;

/** One row per colour. Far more than this is not a person typing. */
const MAX_ROWS_PER_SAVE = 500;

export async function updateStockLevels(
  changes: StockChange[]
): Promise<SaveStockResult> {
  const refusal = await requireAdmin();
  // Widened into this action's own result shape — nothing was written, and
  // everything that was sent counts as skipped.
  if (refusal) {
    return { ...refusal, saved: 0, skipped: Array.isArray(changes) ? changes.length : 0 };
  }

  if (!Array.isArray(changes) || changes.length === 0) {
    return {
      ok: false,
      saved: 0,
      skipped: 0,
      message: "Nothing had changed, so nothing was saved.",
    };
  }

  if (changes.length > MAX_ROWS_PER_SAVE) {
    return {
      ok: false,
      saved: 0,
      skipped: changes.length,
      message:
        "That is too many changes to save at once. Save a smaller batch and try again.",
    };
  }

  let saved = 0;
  let skipped = 0;

  for (const change of changes) {
    const stock = Number(change.stock);

    // A half-typed or nonsense box must never be read as "none left" — that
    // would quietly pull a product out of the shop behind the owner's back.
    const usable =
      Number.isInteger(stock) && stock >= 0 && stock <= MAX_STOCK;
    if (!usable) {
      skipped += 1;
      continue;
    }

    // Re-read the product here rather than trusting what the screen sent, so a
    // stale page cannot write a count onto a colour that no longer exists.
    const product = await repo.products.getById(String(change.productId));
    const variant = product?.variants.find((v) => v.id === change.variantId);
    if (!product || !variant) {
      skipped += 1;
      continue;
    }

    // Already correct — not a failure, just nothing to do.
    if (variant.stock === stock) continue;

    await repo.products.updateStock(product.id, variant.id, stock);
    saved += 1;
  }

  revalidatePath("/admin/inventory");

  if (saved === 0 && skipped === 0) {
    return {
      ok: true,
      saved: 0,
      skipped: 0,
      message: "Those numbers were already correct. Nothing needed saving.",
    };
  }

  if (saved === 0) {
    return {
      ok: false,
      saved: 0,
      skipped,
      message:
        "None of those numbers could be saved. Please check them and try again.",
    };
  }

  const noun = saved === 1 ? "colour" : "colours";
  return {
    ok: true,
    saved,
    skipped,
    message:
      skipped > 0
        ? `Stock saved for ${saved} ${noun}. ${skipped} could not be saved — please check those rows.`
        : `Stock saved for ${saved} ${noun}.`,
  };
}
