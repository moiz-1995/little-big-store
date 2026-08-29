import type { Metadata } from "next";
import { Suspense } from "react";
import { repo } from "@/lib/repositories";
import { CATEGORIES } from "@/data/taxonomy";
import { queryFromParams } from "@/lib/shop-query";
import { ShopLayout } from "@/components/storefront/shop-layout";
import { getAudience } from "@/lib/audience-cookie";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true },
};

export default async function SearchPage(props: PageProps<"/search">) {
  const [params, audience] = await Promise.all([props.searchParams, getAudience()]);
  const term = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const products = term
    ? await repo.products.list(queryFromParams(params, audience ? { audience: audience.id } : {}))
    : [];

  return (
    <Suspense fallback={null}>
      <ShopLayout
        eyebrow="Search"
        title={term ? `“${term}”` : "Search"}
        description={
          term
            ? `${products.length} ${products.length === 1 ? "result" : "results"} for “${term}”.`
            : "Search by name, category or SKU — try “backpack”, “bottle” or “lunch”."
        }
        products={products}
        categories={CATEGORIES}
        emptyHint={`Nothing matched “${term}”. Try a broader word like “bag”, “bottle” or “school”.`}
      />
    </Suspense>
  );
}
