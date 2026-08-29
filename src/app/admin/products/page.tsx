import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { AdminCard, AdminPage, EmptyState } from "@/components/admin/shell";
import { ProductsTable, type ProductRow } from "@/components/admin/products-table";
import { CATEGORY_BY_ID } from "@/data/taxonomy";
import type { Product, ProductStatus, World } from "@/lib/domain/types";
import { totalStock } from "@/lib/format";
import { adminRepo as repo } from "@/lib/repositories";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Products" };

/* ------------------------------------------------------------------ */
/* Filters                                                             */
/* ------------------------------------------------------------------ */

const STATUSES: ProductStatus[] = ["published", "draft", "archived"];

type StatusFilter = ProductStatus | "all";
type WorldFilter = World | "all";

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Everything" },
  { value: "published", label: "In your shop" },
  { value: "draft", label: "Drafts" },
  { value: "archived", label: "Archived" },
];

const WORLD_FILTERS: Array<{ value: WorldFilter; label: string }> = [
  { value: "all", label: "Both halves" },
  { value: "little", label: "Little — for kids" },
  { value: "big", label: "Big — for grown-ups" },
];

const PILL =
  "inline-flex h-11 items-center gap-2 rounded-md border px-4 text-[0.875rem] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40";
const PILL_ON = "border-transparent bg-ink text-[#f2efe9]";
const PILL_OFF = "border-border bg-white text-foreground/75 hover:bg-paper-sunk";

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/**
 * The owner searches for the words on the label: a product name, or the code
 * printed on the box. The shared shop search also reads the description, which
 * makes a code search return things that only mention the word — helpful for a
 * customer browsing, confusing for a shopkeeper looking one item up.
 */
function matches(product: Product, term: string): boolean {
  if (!term) return true;
  const needle = term.toLowerCase();
  return (
    product.name.toLowerCase().includes(needle) ||
    product.sku.toLowerCase().includes(needle) ||
    product.variants.some((variant) => variant.sku.toLowerCase().includes(needle))
  );
}

function toRow(product: Product): ProductRow {
  const front = product.images.find((image) => image.role === "front") ?? product.images[0];
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    sku: product.sku,
    categoryName: CATEGORY_BY_ID.get(product.categoryId)?.name ?? "No category yet",
    world: product.world,
    price: product.price,
    costPrice: product.costPrice,
    stock: totalStock(product),
    lowStockThreshold: product.lowStockThreshold,
    status: product.status,
    thumbnailSrc: front?.src,
  };
}

/* ------------------------------------------------------------------ */

export default async function AdminProductsPage(props: PageProps<"/admin/products">) {
  const params = await props.searchParams;

  const q = first(params.q).trim();
  const statusParam = first(params.status);
  const worldParam = first(params.world);
  const status: StatusFilter = STATUSES.includes(statusParam as ProductStatus)
    ? (statusParam as ProductStatus)
    : "all";
  const world: WorldFilter =
    worldParam === "little" || worldParam === "big" ? worldParam : "all";

  /** Builds a link that changes one filter and leaves the others alone. */
  function filterHref(patch: { status?: StatusFilter; world?: WorldFilter }): string {
    const next = { q, status, world, ...patch };
    const search = new URLSearchParams();
    if (next.q) search.set("q", next.q);
    if (next.status !== "all") search.set("status", next.status);
    if (next.world !== "all") search.set("world", next.world);
    const query = search.toString();
    return query ? `/admin/products?${query}` : "/admin/products";
  }

  // Products are stored one status at a time, so the shelf, the drafts and the
  // archive are read together and joined here — the owner expects one list.
  const lists = await Promise.all(
    STATUSES.map((each) => repo.products.list({ status: each, sort: "name-asc" }))
  );
  const everything = lists.flat();

  const found = everything
    .filter((product) => (world === "all" ? true : product.world === world))
    .filter((product) => matches(product, q))
    .sort((a, b) => a.name.localeCompare(b.name));

  const counts: Record<StatusFilter, number> = {
    all: found.length,
    published: found.filter((p) => p.status === "published").length,
    draft: found.filter((p) => p.status === "draft").length,
    archived: found.filter((p) => p.status === "archived").length,
  };

  const rows = (status === "all" ? found : found.filter((p) => p.status === status)).map(toRow);

  const shopIsEmpty = everything.length === 0;
  const filtersAreOn = Boolean(q) || status !== "all" || world !== "all";

  const addProductButton = (
    <Link
      href="/admin/products/new"
      className="btn-tactile inline-flex h-11 items-center gap-2 rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <Plus className="size-4" aria-hidden="true" />
      Add product
    </Link>
  );

  return (
    <AdminPage
      title="Products"
      description="Everything you sell, plus the ones you have not put in the shop yet."
      actions={addProductButton}
    >
      {shopIsEmpty ? (
        <EmptyState
          title="Nothing in your shop yet"
          body="Add your first product. A name, a photo and a price is enough to start — you can fill in the rest later."
          action={addProductButton}
        />
      ) : (
        <div className="space-y-4">
          <AdminCard>
            <form method="get" action="/admin/products" className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1 basis-[16rem]">
                <label htmlFor="product-search" className="text-[0.8125rem] font-medium">
                  Search by name or product code
                </label>
                <input
                  id="product-search"
                  name="q"
                  type="search"
                  defaultValue={q}
                  placeholder="Orbit, or LB-ORB-18"
                  className="mt-2 h-11 w-full rounded-md border border-input bg-white px-3 text-[1rem] outline-none focus-visible:border-ring"
                />
              </div>

              {/* Searching must not quietly throw away the filters below it. */}
              {status !== "all" && <input type="hidden" name="status" value={status} />}
              {world !== "all" && <input type="hidden" name="world" value={world} />}

              <button
                type="submit"
                className="btn-tactile inline-flex h-11 items-center gap-2 rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <Search className="size-4" aria-hidden="true" />
                Search
              </button>

              {filtersAreOn && (
                <Link
                  href="/admin/products"
                  className="inline-flex h-11 items-center rounded-md px-3 text-[0.875rem] text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  Start again
                </Link>
              )}
            </form>

            <div className="mt-6 space-y-4">
              <div>
                <p id="status-filter" className="text-[0.8125rem] font-medium">
                  Show
                </p>
                <div
                  role="group"
                  aria-labelledby="status-filter"
                  className="mt-2 flex flex-wrap gap-2"
                >
                  {STATUS_FILTERS.map((option) => {
                    const active = option.value === status;
                    return (
                      <Link
                        key={option.value}
                        href={filterHref({ status: option.value })}
                        aria-current={active ? "true" : undefined}
                        className={cn(PILL, active ? PILL_ON : PILL_OFF)}
                      >
                        {option.label}
                        <span
                          data-numeric
                          className={cn(
                            "text-[0.75rem]",
                            active ? "text-[#f2efe9]/70" : "text-muted-foreground"
                          )}
                        >
                          {counts[option.value]}
                        </span>
                      </Link>
                    );
                  })}
                </div>
                <p className="mt-2 text-[0.8125rem] text-muted-foreground">
                  A draft is only visible to you. Archived means it is out of the shop but
                  nothing about it has been lost.
                </p>
              </div>

              <div>
                <p id="world-filter" className="text-[0.8125rem] font-medium">
                  Half of the shop
                </p>
                <div
                  role="group"
                  aria-labelledby="world-filter"
                  className="mt-2 flex flex-wrap gap-2"
                >
                  {WORLD_FILTERS.map((option) => {
                    const active = option.value === world;
                    return (
                      <Link
                        key={option.value}
                        href={filterHref({ world: option.value })}
                        aria-current={active ? "true" : undefined}
                        className={cn(PILL, active ? PILL_ON : PILL_OFF)}
                      >
                        {option.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </AdminCard>

          {rows.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Nothing here matches"
              body={
                q
                  ? `No product matches “${q}” with these filters. Check the spelling, or try a shorter word.`
                  : "No product matches these filters. Try widening them."
              }
              action={
                <Link
                  href="/admin/products"
                  className="inline-flex h-11 items-center rounded-md border border-border bg-white px-5 text-[0.875rem] font-medium outline-none transition-colors hover:bg-paper-sunk focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  Show all products
                </Link>
              }
            />
          ) : (
            <AdminCard
              title={rows.length === 1 ? "1 product" : `${rows.length} products`}
              description="Cost price and what you keep are shown here only. Customers never see either one."
            >
              <ProductsTable rows={rows} />
            </AdminCard>
          )}
        </div>
      )}
    </AdminPage>
  );
}
