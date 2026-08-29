import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Category,
  Collection,
  Product,
  ProductQuery,
} from "@/lib/domain/types";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import {
  toCategory,
  toCollection,
  toIso,
  toProduct,
  toSavePayload,
  type CategoryRow,
  type CollectionRow,
  type ProductRowWithRelations,
} from "@/lib/supabase/mappers";
import type {
  CategoryRepository,
  CollectionRepository,
  ProductRepository,
} from "./types";

/**
 * Supabase catalogue repositories.
 *
 * These satisfy the same interfaces as `mock.ts` and are expected to behave
 * identically, filter for filter. Where the mock walks an array, this walks
 * PostgREST — the filtering happens in the database, never on a fetched-then-
 * discarded page of rows. The two exceptions are called out where they are.
 *
 * ACCESS. There are two product repositories, not one, and the difference is
 * not cosmetic:
 *
 *   PUBLIC (`supabaseProductRepository`) — anon key, RLS applies. The select
 *   does not mention `product_costs` at all, so no storefront render can carry
 *   a margin into an RSC payload however a component is written, and RLS means
 *   a draft is invisible however it is asked for.
 *
 *   ADMIN (`supabaseAdminProductRepository`) — service-role key. Drafts and
 *   archived products are visible because the admin lists them, and the
 *   `product_costs(cost_price)` embed is added because the inventory value and
 *   margin columns have nothing to show without it.
 *
 * One instance cannot be both. Deciding per request from the caller's admin
 * claim was considered and rejected: it makes every storefront read cookie-
 * dependent (so uncacheable), and the first admin to browse the shop would
 * render shelves whose payloads contain cost prices. Which repository a route
 * gets is a property of the route, not of who is looking at it — so it is
 * decided once, in `src/lib/repositories/index.ts`. See the handover notes.
 *
 * Writes always take the service-role client regardless of which repository
 * they were called on, because RLS denies them to anon by design.
 */

export type CatalogAccess = "public" | "admin";

/**
 * Explicit, and `cost_price` is not among them because it is not a column here
 * — it lives in `public.product_costs`, which anon holds no grant on. A
 * `select("*")` would also drag in `search_document` and `search_tsv`, which
 * are index fodder, not data the domain has anywhere to put.
 */
const PRODUCT_COLUMNS = [
  "id",
  "slug",
  "name",
  "kind",
  "world",
  "category_id",
  "status",
  "short_description",
  "description",
  "price",
  "compare_at_price",
  "sku",
  "specs",
  "features",
  "care_instructions",
  "included_items",
  "bundle_of",
  "low_stock_threshold",
  "backorders_allowed",
  "badge",
  "created_at",
  "updated_at",
].join(",");

const PRODUCT_EMBEDS =
  "product_variants(*),product_images(*),product_audiences(audience),product_collections(collection_id,position)";

/** The margin, joined from the table anon cannot open. Admin selects only. */
const COST_EMBED = "product_costs(cost_price)";

const totalStock = (p: Product) => p.variants.reduce((n, v) => n + v.stock, 0);

/**
 * The mock's featured order, unchanged. It ranks on the badge and on total
 * stock; `products.featured_rank` in 0001 is the same expression, but stock is
 * summed across a child table, so this stable re-rank is what guarantees the
 * two agree row for row.
 */
function sortFeatured(list: Product[]): Product[] {
  const rank = (p: Product) =>
    (p.badge === "bestseller" ? 0 : p.badge ? 1 : 2) + (totalStock(p) > 0 ? 0 : 5);
  return [...list].sort((a, b) => {
    const d = rank(a) - rank(b);
    return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
  });
}

/**
 * Escapes `%`, `_` and `\` so they are letters rather than wildcards. `*` is
 * dropped instead of escaped: PostgREST rewrites it to `%` before the value
 * ever becomes a LIKE pattern, so there is no spelling of a literal asterisk
 * to escape it to — and a dropped character narrows the match, where a
 * surviving one would widen it to everything.
 */
const likePattern = (term: string) =>
  `%${term.replace(/\*/g, "").replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function fail(what: string, message: string): never {
  throw new Error(`Supabase ${what} failed: ${message}`);
}

class SupabaseProductRepository implements ProductRepository {
  constructor(private readonly access: CatalogAccess = "public") {}

  private db(): SupabaseClient {
    return this.access === "admin" ? supabaseAdmin() : supabaseServer();
  }

  private select(extraEmbeds: string[] = []): string {
    const embeds = this.access === "admin" ? [PRODUCT_EMBEDS, COST_EMBED] : [PRODUCT_EMBEDS];
    return [PRODUCT_COLUMNS, ...embeds, ...extraEmbeds].join(",");
  }

  async list(query: ProductQuery = {}): Promise<Product[]> {
    const sb = this.db();

    // The extra embeds exist only to filter. They are aliased so the real
    // product_audiences / product_variants arrays come back whole, and `!inner`
    // makes them a join condition — PostgREST nests rather than flattening, so
    // a product in three audiences is still one row.
    const embeds: string[] = [];
    if (query.audience) embeds.push("audience_filter:product_audiences!inner(audience)");
    if (query.inStockOnly) embeds.push("stock_filter:product_variants!inner(stock)");

    let collectionId: string | null = null;
    if (query.collectionSlug) {
      collectionId = await this.collectionId(sb, query.collectionSlug);
      // An unknown slug is ignored rather than emptying the shelf — the mock
      // only applies this filter when the collection resolves.
      if (collectionId) {
        embeds.push("collection_filter:product_collections!inner(collection_id)");
      }
    }

    let q = sb
      .from("products")
      .select(this.select(embeds))
      .eq("status", query.status ?? "published");

    if (query.world) q = q.eq("world", query.world);
    if (query.audience) q = q.eq("audience_filter.audience", query.audience);
    // Stock is never negative, so "some colour has stock" is "total stock > 0".
    if (query.inStockOnly) q = q.gt("stock_filter.stock", 0);
    if (collectionId) q = q.eq("collection_filter.collection_id", collectionId);
    if (query.kinds?.length) q = q.in("kind", query.kinds);
    if (query.categorySlugs?.length) {
      // Unlike a collection, an unmatched category slug empties the result:
      // the mock builds an id set and filters on it, so an empty set matches
      // nothing. `.in()` on an empty array does the same.
      q = q.in("category_id", await this.categoryIds(sb, query.categorySlugs));
    }
    if (typeof query.minPrice === "number") q = q.gte("price", query.minPrice);
    if (typeof query.maxPrice === "number") q = q.lte("price", query.maxPrice);

    // The mock joins name, short description, SKU and the category's name into
    // one string and substring-matches that. `products.search_document` is the
    // same string, kept current by the triggers in 0001, so this is one ILIKE
    // over a trigram index rather than an OR that a term spanning two fields
    // would fall through.
    const term = query.search?.trim();
    if (term) q = q.ilike("search_document", likePattern(term));

    const featured = (query.sort ?? "featured") === "featured";
    switch (query.sort) {
      case "price-asc":
        q = q.order("price", { ascending: true });
        break;
      case "price-desc":
        q = q.order("price", { ascending: false });
        break;
      case "name-asc":
        q = q.order("name", { ascending: true });
        break;
      default:
        q = q.order("created_at", { ascending: false });
    }
    // Second key on every sort: without it two products sharing a price arrive
    // in whatever order the planner felt like, and the shelf reshuffles between
    // two identical requests.
    q = q.order("id", { ascending: true });

    // A featured limit has to wait for the re-rank, or it would slice the wrong
    // products off the end.
    if (query.limit && !featured) q = q.limit(query.limit);

    const { data, error } = await q.returns<ProductRowWithRelations[]>();
    if (error) fail("products.list", error.message);

    const products = (data ?? []).map(toProduct);
    if (!featured) return products;
    const ranked = sortFeatured(products);
    return query.limit ? ranked.slice(0, query.limit) : ranked;
  }

  async getBySlug(slug: string): Promise<Product | null> {
    const { data, error } = await this.db()
      .from("products")
      .select(this.select())
      .eq("slug", slug)
      .returns<ProductRowWithRelations[]>()
      .maybeSingle();
    // A slug nobody has is a 404 upstream, not an exception here.
    if (error) fail("products.getBySlug", error.message);
    return data ? toProduct(data) : null;
  }

  async getById(id: string): Promise<Product | null> {
    const { data, error } = await this.db()
      .from("products")
      .select(this.select())
      .eq("id", id)
      .returns<ProductRowWithRelations[]>()
      .maybeSingle();
    if (error) fail("products.getById", error.message);
    return data ? toProduct(data) : null;
  }

  async getMany(ids: string[]): Promise<Product[]> {
    if (!ids.length) return [];

    const { data, error } = await this.db()
      .from("products")
      .select(this.select())
      .in("id", ids)
      .returns<ProductRowWithRelations[]>();
    if (error) fail("products.getMany", error.message);

    // Preserve the caller's ordering — recently-viewed depends on it.
    const byId = new Map((data ?? []).map((row) => [row.id, toProduct(row)]));
    return ids.map((id) => byId.get(id)).filter((p): p is Product => !!p);
  }

  async related(product: Product, limit = 4): Promise<Product[]> {
    // Every published product is a candidate: a piece that shares nothing but
    // sits at the same price can still out-score one that shares a world, so
    // narrowing the candidate set in SQL would change the answer. Only the four
    // fields the score reads are fetched, then the winners are read in full.
    const { data, error } = await this.db()
      .from("products")
      .select("id,category_id,world,price,product_collections(collection_id)")
      .eq("status", "published")
      .neq("id", product.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .returns<
        {
          id: string;
          category_id: string;
          world: string;
          price: number;
          product_collections: { collection_id: string }[] | null;
        }[]
      >();
    if (error) fail("products.related", error.message);

    const scored = (data ?? [])
      .map((c) => {
        let score = 0;
        if (c.category_id === product.categoryId) score += 5;
        if (c.world === product.world) score += 2;
        score +=
          (c.product_collections ?? []).filter((x) =>
            product.collectionIds.includes(x.collection_id)
          ).length * 2;
        // Nudge toward a similar price bracket.
        score -= Math.min(3, Math.abs(c.price - product.price) / 4000);
        return { id: c.id, score };
      })
      .sort((a, b) => b.score - a.score);

    return this.getMany(scored.slice(0, limit).map((s) => s.id));
  }

  async search(term: string, limit = 12): Promise<Product[]> {
    return this.list({ search: term, limit });
  }

  /**
   * One round trip, one transaction. The product row, its cost, and the four
   * child sets are replaced together by `save_product` (0004) or not at all —
   * the previous shape, a sequence of PostgREST deletes and inserts, left a
   * published product with its photos and colourways destroyed if anything
   * after the first delete failed.
   *
   * Children are replaced wholesale rather than diffed: the editor sends the
   * complete set every time, and a diff would be a second source of truth.
   */
  async save(product: Product): Promise<Product> {
    const { data, error } = await supabaseAdmin()
      .rpc("save_product", { payload: toSavePayload(product) })
      .returns<string>();
    if (error) fail("products.save", error.message);

    // The stored timestamp, not one made up here: `products_set_updated_at`
    // writes now() on every update, and the admin prints this back as
    // "saved at".
    return {
      ...product,
      updatedAt: typeof data === "string" ? toIso(data) : new Date().toISOString(),
    };
  }

  async updateStock(productId: string, variantId: string, stock: number): Promise<void> {
    const sb = supabaseAdmin();
    const { data, error } = await sb
      .from("product_variants")
      .update({ stock: Math.max(0, Math.round(stock)) })
      .eq("id", variantId)
      .eq("product_id", productId)
      .select("id");
    if (error) fail("products.updateStock", error.message);

    // The mock touches updatedAt only when the colour actually existed, and the
    // admin reads that timestamp back as "saved at".
    if (data?.length) await this.touch(sb, productId);
  }

  async setStatus(productId: string, status: Product["status"]): Promise<void> {
    const sb = supabaseAdmin();
    const { error } = await sb
      .from("products")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", productId);
    if (error) fail("products.setStatus", error.message);
  }

  private async touch(sb: SupabaseClient, productId: string): Promise<void> {
    const { error } = await sb
      .from("products")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", productId);
    if (error) fail("products.touch", error.message);
  }

  private async collectionId(sb: SupabaseClient, slug: string): Promise<string | null> {
    const { data, error } = await sb
      .from("collections")
      .select("id")
      .eq("slug", slug)
      .returns<{ id: string }[]>()
      .maybeSingle();
    if (error) fail("collections.getBySlug", error.message);
    return data?.id ?? null;
  }

  private async categoryIds(sb: SupabaseClient, slugs: string[]): Promise<string[]> {
    const { data, error } = await sb
      .from("categories")
      .select("id")
      .in("slug", slugs)
      .returns<{ id: string }[]>();
    if (error) fail("categories.list", error.message);
    return (data ?? []).map((c) => c.id);
  }
}

class SupabaseCategoryRepository implements CategoryRepository {
  async list(): Promise<Category[]> {
    const { data, error } = await supabaseServer()
      .from("categories")
      .select("*")
      // `position` carries the merchandising order the taxonomy file held in
      // its array order. Name is the tiebreak so an unset position never means
      // a random shelf.
      .order("position", { ascending: true, nullsFirst: false })
      .order("name", { ascending: true })
      .returns<CategoryRow[]>();
    if (error) fail("categories.list", error.message);
    return (data ?? []).map(toCategory);
  }

  async getBySlug(slug: string): Promise<Category | null> {
    const { data, error } = await supabaseServer()
      .from("categories")
      .select("*")
      .eq("slug", slug)
      .returns<CategoryRow[]>()
      .maybeSingle();
    if (error) fail("categories.getBySlug", error.message);
    return data ? toCategory(data) : null;
  }
}

class SupabaseCollectionRepository implements CollectionRepository {
  async list(): Promise<Collection[]> {
    return this.query();
  }

  async getBySlug(slug: string): Promise<Collection | null> {
    const { data, error } = await supabaseServer()
      .from("collections")
      .select("*")
      .eq("slug", slug)
      .returns<CollectionRow[]>()
      .maybeSingle();
    if (error) fail("collections.getBySlug", error.message);
    return data ? toCollection(data) : null;
  }

  async featured(): Promise<Collection[]> {
    return this.query(true);
  }

  private async query(featuredOnly = false): Promise<Collection[]> {
    let q = supabaseServer().from("collections").select("*");
    if (featuredOnly) q = q.eq("featured", true);

    const { data, error } = await q
      .order("position", { ascending: true, nullsFirst: false })
      .order("name", { ascending: true })
      .returns<CollectionRow[]>();
    if (error) fail("collections.list", error.message);
    return (data ?? []).map(toCollection);
  }
}

export {
  SupabaseProductRepository,
  SupabaseCategoryRepository,
  SupabaseCollectionRepository,
};

/** Storefront reads. Anon key, RLS, and no `product_costs` embed at all. */
export const supabaseProductRepository = new SupabaseProductRepository("public");

/**
 * Admin reads. Service role, so drafts and archived products are visible and
 * the cost embed is selected — the inventory value and margin columns have
 * nothing to show without it. Wire this one behind /admin only, never into a
 * storefront route: `index.ts` exports it as `adminRepo`.
 */
export const supabaseAdminProductRepository = new SupabaseProductRepository("admin");

// Categories and collections are public taxonomy — one repository each serves
// both audiences, because there is nothing in either that is not already
// printed on the site.
export const supabaseCategoryRepository = new SupabaseCategoryRepository();
export const supabaseCollectionRepository = new SupabaseCollectionRepository();
