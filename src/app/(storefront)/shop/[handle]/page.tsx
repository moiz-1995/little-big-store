import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { repo } from "@/lib/repositories";
import { CATEGORIES } from "@/data/taxonomy";
import { queryFromParams } from "@/lib/shop-query";
import { ShopLayout } from "@/components/storefront/shop-layout";

export async function generateStaticParams() {
  const collections = await repo.collections.list();
  return collections.map((c) => ({ handle: c.slug }));
}

export async function generateMetadata(
  props: PageProps<"/shop/[handle]">
): Promise<Metadata> {
  const { handle } = await props.params;
  const collection = await repo.collections.getBySlug(handle);
  if (!collection) return { title: "Collection not found" };
  return {
    title: collection.name,
    description: collection.description,
    alternates: { canonical: `/shop/${collection.slug}` },
  };
}

export default async function CollectionPage(props: PageProps<"/shop/[handle]">) {
  const [{ handle }, params] = await Promise.all([props.params, props.searchParams]);
  const collection = await repo.collections.getBySlug(handle);
  if (!collection) notFound();

  const query = queryFromParams(params, { collectionSlug: collection.slug });
  const products = await repo.products.list(query);

  // A world-specific collection has no use for a world filter.
  const scoped = collection.world !== "both";
  const categories = scoped
    ? CATEGORIES.filter((c) => c.world === collection.world)
    : CATEGORIES;

  return (
    <Suspense fallback={null}>
      <ShopLayout
        eyebrow={collection.name}
        title={collection.headline}
        description={collection.description}
        products={products}
        categories={categories}
        showWorld={!scoped}
        world={scoped ? (collection.world as "little" | "big") : undefined}
      />
    </Suspense>
  );
}
