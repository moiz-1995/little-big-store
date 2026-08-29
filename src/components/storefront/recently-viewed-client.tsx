"use client";

import Link from "next/link";
import Image from "next/image";
import { useRecentlyViewed } from "@/lib/store/local-lists";
import { formatPKR } from "@/lib/format";

export interface MiniProduct {
  id: string;
  slug: string;
  name: string;
  price: number;
  image: string;
  alt: string;
  tone?: string;
}

/**
 * Recently viewed.
 *
 * The id list lives in localStorage; the catalogue lookup is handed down from
 * the server so the browser never fetches to render a rail of four thumbnails.
 * Renders nothing until hydrated — an empty rail flashing in and out is worse
 * than no rail.
 */
export function RecentlyViewedClient({
  catalog,
  currentProductId,
}: {
  catalog: MiniProduct[];
  currentProductId?: string;
}) {
  const { ids, hydrated } = useRecentlyViewed(currentProductId);
  if (!hydrated) return null;

  const byId = new Map(catalog.map((p) => [p.id, p]));
  const items = ids.map((id) => byId.get(id)).filter((p): p is MiniProduct => !!p).slice(0, 5);
  if (items.length === 0) return null;

  return (
    <section className="mt-24" aria-labelledby="recent-title">
      <div className="flex items-end justify-between gap-4 border-b border-border pb-5">
        <h2 id="recent-title" className="t-h3">
          Recently viewed
        </h2>
      </div>

      <ul className="index-grid mt-6 grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-5">
        {items.map((p) => (
          <li key={p.id} className="index-card">
            <Link href={`/products/${p.slug}`} className="group/rv block">
              <div
                className="relative aspect-4/5 overflow-hidden rounded-md ring-1 ring-black/[0.06]"
                style={{ backgroundColor: p.tone }}
              >
                <Image
                  src={p.image}
                  alt={p.alt}
                  fill
                  sizes="(min-width:1024px) 18vw, 45vw"
                  className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/rv:scale-[1.04]"
                />
              </div>
              <p className="mt-3 text-[0.875rem] font-medium">{p.name}</p>
              <p className="t-index mt-1 text-muted-foreground" data-numeric>
                {formatPKR(p.price)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
