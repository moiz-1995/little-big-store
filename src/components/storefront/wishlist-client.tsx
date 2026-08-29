"use client";

import Link from "next/link";
import Image from "next/image";
import { Heart, X } from "lucide-react";
import { useWishlist } from "@/lib/store/local-lists";
import { formatPKR } from "@/lib/format";
import type { MiniProduct } from "./recently-viewed-client";

export function WishlistClient({ catalog }: { catalog: MiniProduct[] }) {
  const { ids, hydrated, remove, clear } = useWishlist();

  // Reserve the space rather than collapsing — avoids a layout jump on hydrate.
  if (!hydrated) {
    return <div className="mt-12 h-64" aria-hidden="true" />;
  }

  const byId = new Map(catalog.map((p) => [p.id, p]));
  const items = ids.map((id) => byId.get(id)).filter((p): p is MiniProduct => !!p);

  if (items.length === 0) {
    return (
      <div className="mt-12 rounded-lg border border-dashed border-border px-6 py-16 text-center">
        <Heart className="mx-auto size-7 text-muted-foreground/50" aria-hidden="true" />
        <h2 className="t-h3 mt-5">Nothing saved yet</h2>
        <p className="t-meta mx-auto mt-3 max-w-[40ch]">
          Tap the heart on any product to keep it here while you decide.
        </p>
        <Link
          href="/shop"
          className="btn-tactile mt-6 inline-flex h-11 items-center rounded-md bg-ink px-6 text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
        >
          Start browsing
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="mt-10 flex items-center justify-between border-b border-border pb-4">
        <p className="t-index text-muted-foreground">
          <span className="text-foreground" data-numeric>
            {items.length}
          </span>{" "}
          saved
        </p>
        <button
          type="button"
          onClick={clear}
          className="t-index text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Clear list
        </button>
      </div>

      <ul className="index-grid mt-8 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {items.map((p) => (
          <li key={p.id} className="index-card relative">
            <Link href={`/products/${p.slug}`} className="group/w block">
              <div
                className="relative aspect-4/5 overflow-hidden rounded-md ring-1 ring-black/[0.06]"
                style={{ backgroundColor: p.tone }}
              >
                <Image
                  src={p.image}
                  alt={p.alt}
                  fill
                  sizes="(min-width:1024px) 22vw, 45vw"
                  className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/w:scale-[1.04]"
                />
              </div>
              <p className="mt-3 text-[0.9375rem] font-medium">{p.name}</p>
              <p className="t-index mt-1 text-muted-foreground" data-numeric>
                {formatPKR(p.price)}
              </p>
            </Link>
            <button
              type="button"
              onClick={() => remove(p.id)}
              aria-label={`Remove ${p.name} from your wishlist`}
              className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-[#f6f4f0]/90 backdrop-blur-sm transition-transform hover:scale-105"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
