import type { Metadata } from "next";
import { Suspense } from "react";
import { repo } from "@/lib/repositories";
import { CATEGORIES } from "@/data/taxonomy";
import { queryFromParams, describeFilters } from "@/lib/shop-query";
import { ShopLayout } from "@/components/storefront/shop-layout";
import { getAudience } from "@/lib/audience-cookie";

export const metadata: Metadata = {
  title: "Shop all",
  description:
    "Every LITTLE / BIG piece — school backpacks, lunch boxes, bottles, laptop bags and travel gear. Cash on delivery across Pakistan.",
  alternates: { canonical: "/shop" },
};

export default async function ShopPage(props: PageProps<"/shop">) {
  const [params, audience] = await Promise.all([props.searchParams, getAudience()]);
  // The chosen audience scopes /shop too — a filtered shop that quietly stops
  // being filtered the moment you click "Shop all" is the bug this fixes.
  const query = queryFromParams(params, audience ? { audience: audience.id } : {});
  const products = await repo.products.list(query);
  const applied = describeFilters(params);

  return (
    <Suspense fallback={null}>
      <ShopLayout
        eyebrow={audience ? audience.label : "The full index"}
        title={audience ? `Everything for ${audience.label}` : "Shop everything"}
        description={audience ? audience.description : "Every piece we make. Filter by category or price — the URL keeps your selection, so you can send it to someone."}
        products={products}
        categories={CATEGORIES}
        emptyHint={
          applied.length
            ? `Nothing matches ${applied.join(", ")}. Try widening one of those.`
            : undefined
        }
      />
    </Suspense>
  );
}
