import { repo } from "@/lib/repositories";
import { imageForColor } from "./product-media";
import { RecentlyViewedClient, type MiniProduct } from "./recently-viewed-client";

/**
 * Server half of the recently-viewed rail: resolves a minimal catalogue once
 * so the client can look up whatever ids it finds in localStorage without a
 * round trip. Eighteen products of five fields is a few kilobytes.
 */
export async function RecentlyViewed({ currentProductId }: { currentProductId?: string }) {
  const products = await repo.products.list();

  const catalog: MiniProduct[] = products.map((p) => {
    const img = imageForColor(p.images, p.variants[0]?.colorName, "front") ?? p.images[0];
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      price: p.price,
      image: img?.src ?? "",
      alt: img?.alt ?? p.name,
      tone: img?.tone,
    };
  });

  return <RecentlyViewedClient catalog={catalog} currentProductId={currentProductId} />;
}
