import Link from "next/link";
import { ShopToolbar, ShopFilterRail } from "./shop-controls";
import { ProductCard, ProductGrid } from "./product-card";
import { Eyebrow } from "./bits";
import type { Category, Product } from "@/lib/domain/types";

/**
 * Shared shop layout: heading, filter rail, grid, empty state.
 * Used by /shop, every /shop/[collection] and /search, so the three cannot
 * drift apart.
 */
export function ShopLayout({
  eyebrow,
  title,
  description,
  products,
  categories,
  showWorld = true,
  world,
  emptyHint,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  products: Product[];
  categories: Category[];
  showWorld?: boolean;
  world?: "little" | "big";
  emptyHint?: React.ReactNode;
}) {
  return (
    <div className="shell pt-10 pb-24" data-world={world}>
      <header className="max-w-[52rem]">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="t-h1 mt-4 text-[clamp(2rem,1.3rem+3vw,3.75rem)]">{title}</h1>
        {description && <p className="t-lede mt-5 max-w-[54ch]">{description}</p>}
      </header>

      <div className="mt-10">
        <ShopToolbar
          categories={categories}
          resultCount={products.length}
          showWorld={showWorld}
        />
      </div>

      <div className="mt-8 lg:grid lg:grid-cols-[14rem_1fr] lg:gap-12">
        <div className="hidden lg:block">
          <ShopFilterRail categories={categories} showWorld={showWorld} />
        </div>

        <div>
          {products.length === 0 ? (
            <EmptyState hint={emptyHint} />
          ) : (
            <ProductGrid cols="wide">
              {products.map((p, i) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  eager={i < 3}
                  sizes="(min-width:1024px) 28vw, 45vw"
                />
              ))}
            </ProductGrid>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ hint }: { hint?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border px-6 py-16 text-center">
      <h2 className="t-h3">Nothing matches that combination</h2>
      <p className="t-meta mx-auto mt-3 max-w-[44ch]">
        {hint ?? "Try removing a filter, or browse everything and narrow down from there."}
      </p>
      <Link
        href="/shop"
        className="btn-tactile mt-6 inline-flex h-11 items-center rounded-md bg-ink px-6 text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
      >
        Shop everything
      </Link>
    </div>
  );
}
