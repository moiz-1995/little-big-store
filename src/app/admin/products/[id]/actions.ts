"use server";

import { revalidatePath } from "next/cache";
import { adminRepo as repo } from "@/lib/repositories";
import { requireAdmin } from "@/lib/services/require-admin";
import type { Product, ProductSpecs, ProductStatus } from "@/lib/domain/types";
// Type-only import: erased at build time, so no browser code follows it here.
import type { ProductDraft, SaveResult } from "@/components/admin/product-editor";

/**
 * Saving one product.
 *
 * A Server Action is a public POST endpoint, so nothing sent from the browser
 * is trusted: the caller is checked against the database before anything else
 * happens, then every number is re-checked and the two publishing rules are
 * enforced again here, not only in the form. If the browser ever manages to
 * ask for a product with no price to appear in the shop, this refuses.
 *
 * The authorisation is not optional and cannot be delegated to `proxy.ts`:
 * this function is reachable by a POST to any route, and it writes through the
 * service-role client, which no RLS policy constrains. It also returns
 * `costPrice` — see `draftOf`.
 */

const STATUSES: ProductStatus[] = ["draft", "published", "archived"];

/** Optional numbers: anything missing, broken or zero means "not entered". */
function positive(n: unknown): number | undefined {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

/** Whole counts that may legitimately be zero — stock, thresholds. */
function count(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

/** Ticked boxes are stored as `true` or not at all, never as `false`. */
function ticked(v: unknown): true | undefined {
  return v === true ? true : undefined;
}

function text(v: unknown): string | undefined {
  const t = typeof v === "string" ? v.trim() : "";
  return t === "" ? undefined : t;
}

function cleanSpecs(specs: ProductSpecs | undefined): ProductSpecs {
  const s = specs ?? {};
  const d = s.dimensionsCm;
  const w = positive(d?.w);
  const h = positive(d?.h);
  const depth = positive(d?.d);
  return {
    material: text(s.material),
    capacityLitres: typeof s.capacityLitres === "number" && s.capacityLitres > 0 ? s.capacityLitres : undefined,
    volumeMl: positive(s.volumeMl),
    weightGrams: positive(s.weightGrams),
    // A half-entered size is worse than none — a customer measures against it.
    dimensionsCm: w && h && depth ? { w, h, d: depth } : undefined,
    compartments: positive(s.compartments),
    laptopCompartment: ticked(s.laptopCompartment),
    laptopSizeInches:
      typeof s.laptopSizeInches === "number" && s.laptopSizeInches > 0 ? s.laptopSizeInches : undefined,
    bottlePocket: ticked(s.bottlePocket),
    ageRecommendation: text(s.ageRecommendation),
    insulationHours: positive(s.insulationHours),
    closure: text(s.closure),
    straps: text(s.straps),
    waterResistant: ticked(s.waterResistant),
  };
}

/** Mirrors `toDraft` in the editor so the form and the store agree exactly. */
function draftOf(p: Product): ProductDraft {
  return {
    name: p.name,
    categoryId: p.categoryId,
    collectionIds: [...p.collectionIds],
    shortDescription: p.shortDescription,
    status: p.status,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    costPrice: p.costPrice,
    specs: {
      ...p.specs,
      dimensionsCm: p.specs.dimensionsCm ? { ...p.specs.dimensionsCm } : undefined,
    },
    features: p.features.map((f) => ({ ...f })),
    variants: p.variants.map((v) => ({ ...v })),
    lowStockThreshold: p.lowStockThreshold,
    backordersAllowed: p.backordersAllowed,
  };
}

export async function saveProduct(id: string, draft: ProductDraft): Promise<SaveResult> {
  const refusal = await requireAdmin();
  if (refusal) return refusal;

  const existing = await repo.products.getById(id);
  if (!existing) {
    return {
      ok: false,
      message:
        "We could not find this product any more. Go back to Products and open it again.",
    };
  }

  const name = typeof draft.name === "string" ? draft.name.trim() : "";
  if (!name) {
    return { ok: false, message: "Give the product a name before saving." };
  }

  const price = count(draft.price);
  const status = STATUSES.includes(draft.status) ? draft.status : existing.status;

  // The two rules the owner must not be able to break by accident.
  if (status === "published" && price <= 0) {
    return {
      ok: false,
      message:
        "A product in the shop needs a selling price. Add one, or set this product to Hidden.",
    };
  }
  if (status === "published" && existing.images.length === 0) {
    return {
      ok: false,
      message:
        "A product in the shop needs at least one photo. Set it to Hidden until you have one.",
    };
  }

  const variants = (draft.variants ?? [])
    .map((v) => ({
      ...v,
      colorName: typeof v.colorName === "string" ? v.colorName.trim() : "",
      sku: typeof v.sku === "string" ? v.sku.trim() : "",
      stock: count(v.stock),
      priceOverride: positive(v.priceOverride),
    }))
    // A colour with no name cannot be shown or picked, so it is dropped rather
    // than saved as a blank swatch.
    .filter((v) => v.colorName !== "");

  const features = (draft.features ?? [])
    .map((f) => ({
      ...f,
      title: typeof f.title === "string" ? f.title.trim() : "",
      description: typeof f.description === "string" ? f.description.trim() : "",
    }))
    .filter((f) => f.title !== "");

  const next: Product = {
    ...existing,
    name,
    categoryId: draft.categoryId || existing.categoryId,
    collectionIds: [
      ...new Set(
        Array.isArray(draft.collectionIds) ? draft.collectionIds : existing.collectionIds
      ),
    ],
    shortDescription:
      typeof draft.shortDescription === "string" ? draft.shortDescription.trim() : "",
    status,
    price,
    compareAtPrice: positive(draft.compareAtPrice),
    costPrice: positive(draft.costPrice),
    specs: cleanSpecs(draft.specs),
    features,
    variants,
    lowStockThreshold: count(draft.lowStockThreshold),
    backordersAllowed: draft.backordersAllowed === true,
  };

  const saved = await repo.products.save(next);

  // Anywhere this product is read from should show the new version.
  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${id}`);
  revalidatePath("/admin/inventory");
  revalidatePath(`/products/${saved.slug}`);

  return {
    ok: true,
    savedAt: saved.updatedAt,
    saved: draftOf(saved),
    message:
      status === "published"
        ? "Saved. Your shop is showing the new version. These changes last while the shop is running — they are not stored permanently until the database is connected."
        : "Saved, and kept out of the shop. These changes last while the shop is running — they are not stored permanently until the database is connected.",
  };
}
