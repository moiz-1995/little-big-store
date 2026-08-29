import type { Metadata } from "next";
import { repo } from "@/lib/repositories";
import { imageForColor } from "@/components/storefront/product-media";
import { WishlistClient } from "@/components/storefront/wishlist-client";
import type { MiniProduct } from "@/components/storefront/recently-viewed-client";

export const metadata: Metadata = {
  title: "Wishlist",
  description: "Pieces you have saved.",
  robots: { index: false, follow: true },
};

export default async function WishlistPage() {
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

  return (
    <div className="shell pt-10 pb-24">
      <header className="max-w-[46rem]">
        <p className="t-eyebrow text-muted-foreground">Saved</p>
        <h1 className="t-h1 mt-4 text-[clamp(2rem,1.3rem+3vw,3.75rem)]">Your wishlist</h1>
        <p className="t-lede mt-5 max-w-[52ch]">
          Saved on this device only — clearing your browser data clears the list.
        </p>
      </header>

      <WishlistClient catalog={catalog} />
    </div>
  );
}
