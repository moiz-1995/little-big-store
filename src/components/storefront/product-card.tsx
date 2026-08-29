"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Heart, Plus, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import type { Product } from "@/lib/domain/types";
import { Price, ProductBadge, Swatch } from "./bits";
import { ProductMedia, hoverImageForColor, imageForColor } from "./product-media";
import { useCart } from "@/lib/store/cart";
import { useWishlist } from "@/lib/store/local-lists";
import { fitsLine, indexLine } from "@/lib/format";
import { recordMorph } from "@/components/motion/morph";

/**
 * Product card.
 *
 * Three things happen in one hover: the plate crossfades to the angled shot,
 * the measured index rises into the line the summary vacates, and the rest of
 * the grid recedes (`.index-grid`, globals.css). Hovering a swatch retargets
 * the plate before you have committed to a colour.
 *
 * The whole plate is a stretched link; the wishlist and quick-add buttons sit
 * above it rather than inside it, so no interactive element is nested in an
 * anchor.
 */
export function ProductCard({
  product,
  sizes = "(min-width:1280px) 24vw, (min-width:768px) 33vw, 50vw",
  eager = false,
  className,
  morph = true,
}: {
  product: Product;
  sizes?: string;
  eager?: boolean;
  className?: string;
  /** Off when the same product can appear twice on one page: two cards would
   *  both record under one name, and the product page would grow out of
   *  whichever happened to be clicked last rather than the one clicked. */
  morph?: boolean;
}) {
  const { add } = useCart();
  const wishlist = useWishlist();

  const firstAvailable = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [activeColor, setActiveColor] = useState(firstAvailable?.colorName);
  const [hovered, setHovered] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const plateRef = useRef<HTMLDivElement>(null);

  const activeVariant =
    product.variants.find((v) => v.colorName === activeColor) ?? firstAvailable;
  const primary = imageForColor(product.images, activeColor, "front");
  const secondary = hoverImageForColor(product.images, activeColor);
  const soldOut = product.variants.every((v) => v.stock <= 0);
  // On hover the summary gives way to what the piece actually holds — a size in
  // words plus its capacity. Raw centimetres belong on the product page, not here.
  const capacity = indexLine(product.specs, { max: 1 })[0];
  const fits = fitsLine(product.specs, product.kind);
  const hoverFacts = [capacity, fits].filter(Boolean) as string[];

  function quickAdd() {
    if (!activeVariant || activeVariant.stock <= 0 || !primary) return;
    add(
      {
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        variantId: activeVariant.id,
        variantLabel: activeVariant.colorName,
        colorHex: activeVariant.colorHex,
        sku: activeVariant.sku,
        unitPrice: activeVariant.priceOverride ?? product.price,
        compareAtPrice: product.compareAtPrice,
        image: primary.src,
        maxStock: activeVariant.stock,
        litres: product.specs.capacityLitres,
        grams: product.specs.weightGrams,
      },
      plateRef.current?.getBoundingClientRect() ?? null
    );
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1500);
  }

  return (
    <article
      className={cn("index-card group/card flex flex-col", className)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setActiveColor(firstAvailable?.colorName);
      }}
    >
      {/* ---------------- plate ---------------- */}
      <div
        ref={plateRef}
        className="relative overflow-hidden rounded-md ring-1 ring-black/[0.06] transition-shadow duration-500 group-hover/card:shadow-[0_18px_44px_-24px_rgba(18,22,28,0.42)]"
      >
        {primary && (
          <ProductMedia
            image={primary}
            sizes={sizes}
            eager={eager}
            imgClassName="transition-transform duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/card:scale-[1.035]"
          />
        )}

        {secondary && (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 transition-opacity duration-500",
              hovered ? "opacity-100" : "opacity-0"
            )}
          >
            <ProductMedia
              image={{ ...secondary, alt: "" }}
              sizes={sizes}
              className="h-full"
              imgClassName="scale-[1.02]"
            />
          </div>
        )}

        {product.badge && (
          <div className="pointer-events-none absolute top-3 left-3 z-20">
            <ProductBadge badge={product.badge} />
          </div>
        )}

        {soldOut && (
          <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-[#f6f4f0]/70">
            <span className="t-index rounded-sm bg-ink px-3 py-1.5 text-[#f2efe9]">
              Out of stock
            </span>
          </div>
        )}

        {/* stretched link — the plate itself navigates. The click is also
            where the plate hands its position to the product page, so the
            hero can grow out of exactly this rectangle. */}
        <Link
          href={`/products/${product.slug}`}
          onClick={() => {
            if (morph) recordMorph(`product-${product.slug}`, plateRef.current);
          }}
          className="absolute inset-0 z-10 rounded-md"
          aria-label={`${product.name}. ${product.shortDescription}`}
        />

        <button
          type="button"
          onClick={() => wishlist.toggle(product.id)}
          aria-pressed={wishlist.has(product.id)}
          aria-label={
            wishlist.has(product.id)
              ? `Remove ${product.name} from your wishlist`
              : `Save ${product.name} to your wishlist`
          }
          className="absolute top-3 right-3 z-30 grid size-9 place-items-center rounded-full bg-[#f6f4f0]/88 text-ink backdrop-blur-sm transition-all duration-300 hover:scale-105 hover:bg-[#f6f4f0] active:scale-95 md:opacity-0 md:group-hover/card:opacity-100 md:focus-visible:opacity-100"
        >
          <Heart
            className={cn(
              "size-4 transition-all duration-300",
              wishlist.has(product.id) && "fill-coral stroke-coral"
            )}
          />
        </button>

        {!soldOut && (
          <button
            type="button"
            onClick={quickAdd}
            aria-label={`Add ${product.name}${activeVariant ? ` in ${activeVariant.colorName}` : ""} to your bag`}
            className={cn(
              "btn-tactile absolute right-3 bottom-3 z-30 inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-[0.6875rem] font-semibold tracking-[0.12em] text-[#f2efe9] uppercase",
              "transition-all duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-ink-800",
              "md:translate-y-2.5 md:opacity-0 md:group-hover/card:translate-y-0 md:group-hover/card:opacity-100 md:focus-visible:translate-y-0 md:focus-visible:opacity-100"
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              {justAdded ? (
                <motion.span
                  key="added"
                  className="inline-flex items-center gap-1.5"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.18 }}
                >
                  <Check className="size-3.5" aria-hidden="true" /> Added
                </motion.span>
              ) : (
                <motion.span
                  key="add"
                  className="inline-flex items-center gap-1.5"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.18 }}
                >
                  <Plus className="size-3.5" aria-hidden="true" /> Quick add
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        )}
      </div>

      {/* ---------------- meta ---------------- */}
      <div className="pt-4">
        {/* Below sm a card is about 170px wide — a price plus a sale badge
            simply does not fit beside the title, and shrink-0 made it push out
            of the card and scroll the whole document. Stack it there. */}
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="t-h3 text-[1rem] leading-tight tracking-[-0.015em] md:text-[1.0625rem]">
              <Link href={`/products/${product.slug}`} className="hover:opacity-70 transition-opacity">
                {product.name}
              </Link>
            </h3>

            <div className="relative mt-1.5 h-[1.15rem] overflow-hidden">
              <span
                className={cn(
                  "t-meta absolute inset-0 block truncate transition-all duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                  hovered && hoverFacts.length
                    ? "-translate-y-full opacity-0"
                    : "translate-y-0 opacity-100"
                )}
              >
                {product.shortDescription}
              </span>
              {hoverFacts.length > 0 && (
                <span
                  aria-hidden={!hovered}
                  className={cn(
                    "t-index absolute inset-0 block truncate text-muted-foreground transition-all duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    hovered ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
                  )}
                >
                  {hoverFacts.map((f, i) => (
                    <span key={f}>
                      {i > 0 && <span className="mx-1.5 opacity-40">·</span>}
                      {f}
                    </span>
                  ))}
                </span>
              )}
            </div>
          </div>

          <Price
            price={product.price}
            compareAtPrice={product.compareAtPrice}
            size="sm"
            className="shrink-0 sm:pt-0.5 sm:text-right"
          />
        </div>

        {product.variants.length > 1 && (
          <div className="mt-3 flex items-center gap-2">
            {product.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onMouseEnter={() => setActiveColor(v.colorName)}
                onFocus={() => setActiveColor(v.colorName)}
                onClick={() => setActiveColor(v.colorName)}
                aria-label={`Show ${product.name} in ${v.colorName}${v.stock <= 0 ? " — out of stock" : ""}`}
                aria-pressed={activeColor === v.colorName}
                className={cn("rounded-full p-0.5", v.stock <= 0 && "opacity-35")}
              >
                <Swatch
                  hex={v.colorHex}
                  label={v.colorName}
                  size="sm"
                  selected={activeColor === v.colorName}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

/** Grid wrapper that makes siblings recede on hover. */
export function ProductGrid({
  children,
  className,
  cols = "default",
}: {
  children: React.ReactNode;
  className?: string;
  cols?: "default" | "wide";
}) {
  return (
    <div
      className={cn(
        "index-grid grid gap-x-5 gap-y-10 md:gap-x-6 md:gap-y-14",
        cols === "wide" ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        className
      )}
    >
      {children}
    </div>
  );
}
