import { AUDIENCES, isAudienceId, type AudienceId } from "@/lib/domain/audience";
import type {
  Category,
  Collection,
  MediaRole,
  Product,
  ProductFeature,
  ProductImage,
  ProductKind,
  ProductSpecs,
  ProductStatus,
  ProductVariant,
  World,
} from "@/lib/domain/types";

/**
 * Row <-> domain mapping.
 *
 * The database column names shadow the domain field names (section 3 of
 * BACKEND_INTEGRATION_PLAN.md), so most of this file is mechanical on purpose.
 * The places it is not — the deterministic ordering of images, variants and
 * collection membership, the timestamp normalisation, and `cost_price` living
 * in another table — are the places where a Supabase read could otherwise
 * disagree with the mock or hand out something it must not.
 *
 * COST PRICE IS NOT A COLUMN ON `products`. It is one row in
 * `public.product_costs`, which `anon` holds no grant on at all (0001_init.sql,
 * 0002_rls.sql). It arrives here as an embed only the admin select asks for,
 * and it leaves through `toSavePayload`, never through `toProductRow`. Moving
 * it back onto the products row is not a shortcut — it is the exact thing the
 * split exists to prevent.
 *
 * The `world` / `status` / `kind` / `role` casts trust the CHECK constraints the
 * schema puts on those columns. `audience` and `badge` are validated here
 * instead, because both feed logic rather than being carried through.
 */

/* ------------------------------------------------------------------ */
/* Rows                                                                */
/* ------------------------------------------------------------------ */

export interface ProductRow {
  id: string;
  slug: string;
  name: string;
  kind: string;
  world: string;
  category_id: string;
  status: string;
  short_description: string | null;
  description: string[] | null;
  price: number;
  compare_at_price: number | null;
  sku: string;
  specs: ProductSpecs | null;
  features: ProductFeature[] | null;
  care_instructions: string[] | null;
  included_items: string[] | null;
  bundle_of: string[] | null;
  low_stock_threshold: number;
  backorders_allowed: boolean;
  badge: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductVariantRow {
  id: string;
  product_id: string;
  color_name: string;
  color_hex: string;
  size: string | null;
  sku: string;
  stock: number;
  price_override: number | null;
  image_id: string | null;
  position: number | null;
}

export interface ProductImageRow {
  id: string;
  product_id: string;
  /** `src`, not `url` — 0001 names the column after the domain field. */
  src: string;
  alt: string;
  role: string;
  width: number;
  height: number;
  tone: string | null;
  color_name: string | null;
  position: number | null;
}

export interface ProductAudienceRow {
  product_id: string;
  audience: string;
}

export interface ProductCollectionRow {
  product_id: string;
  collection_id: string;
  position: number | null;
}

/**
 * One row per product, so PostgREST embeds `product_costs` as an object — but
 * it returns an array wherever it cannot prove the join is to-one. Both shapes
 * are accepted rather than depending on which.
 */
export type ProductCostEmbed =
  | { cost_price: number | null }
  | { cost_price: number | null }[]
  | null;

/** A product with the embeds every catalogue read asks for. */
export interface ProductRowWithRelations extends ProductRow {
  product_variants: ProductVariantRow[] | null;
  product_images: ProductImageRow[] | null;
  product_audiences: Pick<ProductAudienceRow, "audience">[] | null;
  product_collections: Pick<ProductCollectionRow, "collection_id" | "position">[] | null;
  /** Admin selects only. Absent — not null — under the anon key. */
  product_costs?: ProductCostEmbed;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  world: string;
  blurb: string | null;
  position: number | null;
}

export interface CollectionRow {
  id: string;
  slug: string;
  name: string;
  headline: string;
  description: string;
  world: string;
  featured: boolean;
  position: number | null;
}

/**
 * What `save_product(payload)` in 0004 takes. Assembled here so every column
 * name in the write path stays in this file, the way the read path already is.
 */
export interface SaveProductPayload {
  product: ProductRow;
  /** A number upserts the row in product_costs; null deletes it. */
  cost_price: number | null;
  images: ProductImageRow[];
  variants: ProductVariantRow[];
  audiences: ProductAudienceRow[];
  collections: ProductCollectionRow[];
}

/* ------------------------------------------------------------------ */
/* Row -> domain                                                       */
/* ------------------------------------------------------------------ */

/**
 * The four values the CHECK on products.badge allows, which are the four the
 * domain allows. Carried through verbatim in both directions and never derived
 * from stock: `products.featured_rank` ranks on the stored badge, so a badge
 * invented here would order the shelf in a way the database cannot reproduce,
 * and the mock produces no badge it was not given. Low stock already reaches
 * the shopper through StockPill, from the same threshold.
 */
const BADGES = ["new", "bestseller", "bundle", "last-few"] as const;
type Badge = (typeof BADGES)[number];

const isBadge = (v: string | null | undefined): v is Badge =>
  typeof v === "string" && (BADGES as readonly string[]).includes(v);

const AUDIENCE_ORDER = new Map(AUDIENCES.map((a, i) => [a.id, i]));

/** Postgres returns `+00:00`; the domain and every sort compare ISO `Z` strings. */
export function toIso(value: string): string {
  const t = Date.parse(value);
  return Number.isNaN(t) ? value : new Date(t).toISOString();
}

/**
 * Children arrive in whatever order the planner produced. Ordering here rather
 * than in each query means every read of a product — list, slug, id, related —
 * hands the UI the same cover shot and the same first swatch.
 */
const byPosition = (
  a: { position: number | null; id: string },
  b: { position: number | null; id: string }
) => (a.position ?? 0) - (b.position ?? 0) || a.id.localeCompare(b.id);

/** The same rule for collection membership, which is keyed by a pair, not an id. */
const byCollectionPosition = (
  a: { position: number | null; collection_id: string },
  b: { position: number | null; collection_id: string }
) =>
  (a.position ?? 0) - (b.position ?? 0) ||
  a.collection_id.localeCompare(b.collection_id);

export function toProductImage(row: ProductImageRow): ProductImage {
  return {
    id: row.id,
    src: row.src,
    alt: row.alt,
    role: row.role as MediaRole,
    // NOT NULL with a `> 0` check in 0001, so there is nothing to default to.
    width: row.width,
    height: row.height,
    tone: row.tone ?? undefined,
    colorName: row.color_name ?? undefined,
  };
}

export function toProductVariant(row: ProductVariantRow): ProductVariant {
  return {
    id: row.id,
    colorName: row.color_name,
    colorHex: row.color_hex,
    size: row.size ?? undefined,
    sku: row.sku,
    stock: row.stock,
    priceOverride: row.price_override ?? undefined,
    imageId: row.image_id ?? undefined,
  };
}

function toAudiences(rows: Pick<ProductAudienceRow, "audience">[] | null): AudienceId[] {
  return (rows ?? [])
    .map((r) => r.audience)
    .filter(isAudienceId)
    .sort((a, b) => (AUDIENCE_ORDER.get(a) ?? 0) - (AUDIENCE_ORDER.get(b) ?? 0));
}

function toCostPrice(embed: ProductCostEmbed | undefined): number | undefined {
  const row = Array.isArray(embed) ? embed[0] : embed;
  return row?.cost_price ?? undefined;
}

export function toProduct(row: ProductRowWithRelations): Product {
  const images = [...(row.product_images ?? [])].sort(byPosition).map(toProductImage);
  const variants = [...(row.product_variants ?? [])].sort(byPosition).map(toProductVariant);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: row.kind as ProductKind,
    world: row.world as World,
    audiences: toAudiences(row.product_audiences),
    categoryId: row.category_id,
    collectionIds: [...(row.product_collections ?? [])]
      .sort(byCollectionPosition)
      .map((c) => c.collection_id),
    status: row.status as ProductStatus,
    shortDescription: row.short_description ?? "",
    description: row.description ?? [],
    price: row.price,
    compareAtPrice: row.compare_at_price ?? undefined,
    // Undefined on every storefront read: the embed is not in that select.
    costPrice: toCostPrice(row.product_costs),
    sku: row.sku,
    images,
    variants,
    features: row.features ?? [],
    specs: row.specs ?? {},
    careInstructions: row.care_instructions ?? undefined,
    includedItems: row.included_items ?? undefined,
    bundleOf: row.bundle_of ?? undefined,
    lowStockThreshold: row.low_stock_threshold,
    backordersAllowed: row.backorders_allowed,
    badge: isBadge(row.badge) ? row.badge : undefined,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    world: row.world as World,
    blurb: row.blurb ?? undefined,
  };
}

export function toCollection(row: CollectionRow): Collection {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    headline: row.headline,
    description: row.description,
    world: row.world as Collection["world"],
    featured: row.featured,
  };
}

/* ------------------------------------------------------------------ */
/* Domain -> row                                                       */
/* ------------------------------------------------------------------ */

export function toProductRow(p: Product): ProductRow {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    kind: p.kind,
    world: p.world,
    category_id: p.categoryId,
    status: p.status,
    short_description: p.shortDescription,
    description: p.description,
    price: p.price,
    compare_at_price: p.compareAtPrice ?? null,
    sku: p.sku,
    specs: p.specs,
    features: p.features,
    care_instructions: p.careInstructions ?? null,
    included_items: p.includedItems ?? null,
    bundle_of: p.bundleOf ?? null,
    low_stock_threshold: p.lowStockThreshold,
    backorders_allowed: p.backordersAllowed,
    badge: isBadge(p.badge) ? p.badge : null,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

/** Array order becomes `position`, so a reorder in the admin is a real edit. */
export function toImageRows(p: Product): ProductImageRow[] {
  return p.images.map((img, i) => ({
    id: img.id,
    product_id: p.id,
    src: img.src,
    alt: img.alt,
    role: img.role,
    width: img.width,
    height: img.height,
    tone: img.tone ?? null,
    color_name: img.colorName ?? null,
    position: i,
  }));
}

export function toVariantRows(p: Product): ProductVariantRow[] {
  const imageIds = new Set(p.images.map((i) => i.id));
  return p.variants.map((v, i) => ({
    id: v.id,
    product_id: p.id,
    color_name: v.colorName,
    color_hex: v.colorHex,
    size: v.size ?? null,
    sku: v.sku,
    stock: v.stock,
    price_override: v.priceOverride ?? null,
    // A swatch pointing at a photo the owner has since removed would fail the
    // foreign key and lose the entire save; dropping the pointer costs the
    // gallery only its jump-to-colour.
    image_id: v.imageId && imageIds.has(v.imageId) ? v.imageId : null,
    position: i,
  }));
}

export function toAudienceRows(p: Product): ProductAudienceRow[] {
  return [...new Set(p.audiences)].map((audience) => ({ product_id: p.id, audience }));
}

/**
 * `position` is written for the same reason it is on images and variants: the
 * column exists in 0001, and leaving it at 0 for every row means two reads of
 * the same product can disagree about the order of its collections.
 */
export function toCollectionRows(p: Product): ProductCollectionRow[] {
  return [...new Set(p.collectionIds)].map((collection_id, i) => ({
    product_id: p.id,
    collection_id,
    position: i,
  }));
}

export function toSavePayload(p: Product): SaveProductPayload {
  return {
    product: toProductRow(p),
    cost_price: typeof p.costPrice === "number" ? p.costPrice : null,
    images: toImageRows(p),
    variants: toVariantRows(p),
    audiences: toAudienceRows(p),
    collections: toCollectionRows(p),
  };
}
