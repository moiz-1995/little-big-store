import type { ProductQuery, SortKey, World } from "@/lib/domain/types";

/**
 * Turns URL search params into a ProductQuery.
 *
 * One place, used by /shop, /shop/[handle] and /search, so a filter behaves
 * identically wherever it appears — and so the shape handed to the repository
 * stays storage-agnostic.
 */

const PRICE_BANDS: Record<string, { min?: number; max?: number }> = {
  "0-2500": { max: 2500 },
  "2500-5000": { min: 2500, max: 5000 },
  "5000-10000": { min: 5000, max: 10000 },
  "10000-": { min: 10000 },
};

const SORTS: SortKey[] = ["featured", "newest", "price-asc", "price-desc", "name-asc"];

type Params = Record<string, string | string[] | undefined>;

const many = (v: string | string[] | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

const one = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

export function queryFromParams(params: Params, base: ProductQuery = {}): ProductQuery {
  const worldRaw = one(params.world);
  const world: World | undefined =
    worldRaw === "little" || worldRaw === "big" ? worldRaw : undefined;

  const sortRaw = one(params.sort) as SortKey | undefined;
  const sort = sortRaw && SORTS.includes(sortRaw) ? sortRaw : "featured";

  const bandKey = one(params.price);
  const band = bandKey ? PRICE_BANDS[bandKey] : undefined;

  const categorySlugs = many(params.category).filter(Boolean);

  return {
    ...base,
    world: world ?? base.world,
    categorySlugs: categorySlugs.length ? categorySlugs : base.categorySlugs,
    minPrice: band?.min,
    maxPrice: band?.max,
    inStockOnly: one(params.stock) === "in" || base.inStockOnly,
    search: one(params.q)?.trim() || base.search,
    sort,
  };
}

/** A human summary of what is filtered, for the empty state and the heading. */
export function describeFilters(params: Params): string[] {
  const bits: string[] = [];
  const world = one(params.world);
  if (world) bits.push(world === "little" ? "Little" : "Big");
  many(params.category).forEach((c) => bits.push(c.replace(/-/g, " ")));
  const price = one(params.price);
  if (price) bits.push(price === "10000-" ? "over Rs. 10,000" : `Rs. ${price.replace("-", "–")}`);
  if (one(params.stock) === "in") bits.push("in stock");
  return bits;
}
