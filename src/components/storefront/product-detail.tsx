"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, Heart, ShoppingBag, Truck, RotateCcw, Banknote } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Product } from "@/lib/domain/types";
import { ProductGallery } from "./product-gallery";
import { spec3DFor } from "@/lib/3d/catalog-3d.js";
import { IndexStrip, Price, ProductBadge, StockPill } from "./bits";
import { QtyStepper } from "./cart-drawer";
import { useCart } from "@/lib/store/cart";
import { useWishlist } from "@/lib/store/local-lists";
import { WhatsAppButton } from "./whatsapp-cta";
import { COMMERCE } from "@/lib/site";
import { formatPKR } from "@/lib/format";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * The buying half of a product page.
 *
 * Owns the selected colourway, which drives both the gallery's image set and
 * the price/stock readout. Adding to the bag flies the current shot into the
 * header and opens the drawer — one gesture, one confirmation.
 */
export function ProductDetail({ product }: { product: Product }) {
  const router = useRouter();
  const { add, openCart } = useCart();
  const wishlist = useWishlist();

  const firstAvailable = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstAvailable?.id);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const galleryRef = useRef<HTMLDivElement>(null);

  const variant =
    product.variants.find((v) => v.id === variantId) ?? firstAvailable;

  // The gallery shows only the selected colourway, falling back to everything
  // if a colourway has no dedicated shots.
  const images = useMemo(() => {
    const forColor = product.images.filter((i) => i.colorName === variant?.colorName);
    return forColor.length ? forColor : product.images;
  }, [product.images, variant?.colorName]);

  const unitPrice = variant?.priceOverride ?? product.price;
  const soldOut = !variant || variant.stock <= 0;
  const allSoldOut = product.variants.every((v) => v.stock <= 0);

  function addToBag(then?: () => void) {
    if (!variant || soldOut) return;
    const img = images[0] ?? product.images[0];
    add(
      {
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        variantId: variant.id,
        variantLabel: variant.colorName,
        colorHex: variant.colorHex,
        sku: variant.sku,
        unitPrice,
        compareAtPrice: product.compareAtPrice,
        image: img.src,
        maxStock: variant.stock,
        litres: product.specs.capacityLitres,
        grams: product.specs.weightGrams,
        quantity: qty,
      },
      galleryRef.current?.getBoundingClientRect() ?? null
    );
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
    then?.();
  }

  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
      {/* ---------------- gallery ---------------- */}
      <div ref={galleryRef} className="lg:sticky lg:top-[88px] lg:self-start">
        <ProductGallery
          images={images}
          productName={product.name}
          spec3D={spec3DFor(product.slug, variant?.colorName)}
          morphName={`product-${product.slug}`}
        />
      </div>

      {/* ---------------- buy panel ---------------- */}
      <div className="lg:py-2">
        {product.badge && (
          <div className="mb-4">
            <ProductBadge badge={product.badge} />
          </div>
        )}

        <h1 className="t-h1 text-[clamp(1.75rem,1.1rem+2.2vw,2.75rem)]">{product.name}</h1>
        <p className="t-lede mt-3 max-w-[46ch]">{product.shortDescription}</p>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Price price={unitPrice} compareAtPrice={product.compareAtPrice} size="lg" />
          {variant && (
            <StockPill available={variant.stock} threshold={product.lowStockThreshold} />
          )}
        </div>

        <IndexStrip specs={product.specs} className="mt-4" />

        {/* colourways */}
        {product.variants.length > 0 && (
          <fieldset className="mt-8">
            <legend className="t-index text-muted-foreground">
              Colour
              <span className="ml-2 text-foreground">{variant?.colorName}</span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {product.variants.map((v) => {
                const out = v.stock <= 0;
                const selected = v.id === variant?.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setVariantId(v.id);
                      setQty(1);
                    }}
                    disabled={out}
                    aria-pressed={selected}
                    aria-label={`${v.colorName}${out ? " — out of stock" : ""}`}
                    className={cn(
                      "group/sw relative flex items-center gap-2.5 rounded-md border px-3 py-2 transition-all duration-300",
                      selected
                        ? "border-ink bg-ink text-[#f2efe9]"
                        : "border-input hover:border-ink/40",
                      out && "cursor-not-allowed opacity-40"
                    )}
                  >
                    <span
                      className="size-4 rounded-full ring-1 ring-inset ring-black/20"
                      style={{ backgroundColor: v.colorHex }}
                      aria-hidden="true"
                    />
                    <span className="text-[0.8125rem] font-medium">{v.colorName}</span>
                    {out && <span className="t-index opacity-80">Sold out</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {/* quantity + add */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <QtyStepper
            value={qty}
            max={variant?.stock ?? 1}
            onChange={setQty}
            label={product.name}
            size="md"
          />

          <button
            type="button"
            onClick={() => addToBag(openCart)}
            disabled={soldOut}
            className={cn(
              "btn-tactile relative flex h-12 min-w-[13rem] flex-1 items-center justify-center gap-2 overflow-hidden rounded-md text-[0.6875rem] font-semibold tracking-[0.15em] uppercase transition-colors",
              soldOut
                ? "cursor-not-allowed bg-paper-sunk text-muted-foreground"
                : "bg-ink text-[#f2efe9] hover:bg-ink-800"
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              {soldOut ? (
                <span key="out">Out of stock</span>
              ) : added ? (
                <motion.span
                  key="added"
                  className="inline-flex items-center gap-2"
                  initial={{ y: 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -14, opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                >
                  <Check className="size-4" aria-hidden="true" />
                  Added to bag
                </motion.span>
              ) : (
                <motion.span
                  key="add"
                  className="inline-flex items-center gap-2"
                  initial={{ y: 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -14, opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                >
                  <ShoppingBag className="size-4" aria-hidden="true" />
                  Add to bag — {formatPKR(unitPrice * qty)}
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          <button
            type="button"
            onClick={() => wishlist.toggle(product.id)}
            aria-pressed={wishlist.has(product.id)}
            aria-label={
              wishlist.has(product.id)
                ? `Remove ${product.name} from your wishlist`
                : `Save ${product.name} to your wishlist`
            }
            className="btn-tactile grid size-12 shrink-0 place-items-center rounded-md border border-input transition-colors hover:bg-paper-sunk"
          >
            <Heart
              className={cn(
                "size-[18px] transition-all",
                wishlist.has(product.id) && "fill-coral stroke-coral"
              )}
            />
          </button>
        </div>

        {!soldOut && (
          <button
            type="button"
            onClick={() => addToBag(() => router.push("/checkout"))}
            className="btn-tactile mt-3 flex h-12 w-full items-center justify-center rounded-md border border-ink text-[0.6875rem] font-semibold tracking-[0.15em] uppercase transition-colors hover:bg-ink hover:text-[#f2efe9]"
          >
            Buy it now
          </button>
        )}

        {allSoldOut && (
          <p className="t-meta mt-3">
            Everything in this line is out of stock. Message us and we will tell you when
            it is back.
          </p>
        )}

        {/* reassurance */}
        <ul className="mt-8 grid gap-px overflow-hidden rounded-md bg-border">
          {[
            {
              icon: Banknote,
              title: "Cash on delivery",
              body: "Pay the rider when it arrives. No card needed.",
            },
            {
              icon: Truck,
              title: `Delivery ${COMMERCE.deliveryEstimate}`,
              body: `Free over ${formatPKR(COMMERCE.freeDeliveryThreshold)}, otherwise ${formatPKR(COMMERCE.standardDeliveryFee)}.`,
            },
            {
              icon: RotateCcw,
              title: `${COMMERCE.returnWindowDays}-day returns`,
              body: "Unused, with tags. We arrange the pickup.",
            },
          ].map((r) => (
            <li key={r.title} className="flex gap-3 bg-[#f6f4f0] px-4 py-3.5">
              <r.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="text-[0.875rem] font-medium">{r.title}</p>
                <p className="t-meta mt-0.5">{r.body}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <WhatsAppButton message={`Hi! I have a question about the ${product.name}.`}>
            Need help ordering?
          </WhatsAppButton>
          <Link
            href="/delivery-returns"
            className="text-[0.875rem] text-muted-foreground underline-offset-4 hover:underline"
          >
            Delivery &amp; returns
          </Link>
        </div>

        <p className="t-index mt-6 text-muted-foreground/70">SKU {variant?.sku ?? product.sku}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sticky mobile bar                                                   */
/* ------------------------------------------------------------------ */

/**
 * Appears once the main Add to bag button has scrolled away, so the action is
 * always one thumb-reach from the bottom of a phone.
 */
export function StickyBuyBar({ product }: { product: Product }) {
  const { add, openCart } = useCart();
  const [visible, setVisible] = useState(false);
  const firstAvailable = product.variants.find((v) => v.stock > 0) ?? product.variants[0];

  // Show once the reader has moved past the main Add to bag button.
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 620);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!firstAvailable) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-[#f6f4f0]/96 px-4 py-3 backdrop-blur-md lg:hidden"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ duration: 0.36, ease: EASE }}
        >
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.8125rem] font-medium">{product.name}</p>
              <p className="text-[0.8125rem] text-muted-foreground" data-numeric>
                {formatPKR(product.price)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const img = product.images[0];
                add({
                  productId: product.id,
                  productSlug: product.slug,
                  productName: product.name,
                  variantId: firstAvailable.id,
                  variantLabel: firstAvailable.colorName,
                  colorHex: firstAvailable.colorHex,
                  sku: firstAvailable.sku,
                  unitPrice: firstAvailable.priceOverride ?? product.price,
                  compareAtPrice: product.compareAtPrice,
                  image: img?.src ?? "",
                  maxStock: firstAvailable.stock,
                  litres: product.specs.capacityLitres,
                  grams: product.specs.weightGrams,
                });
                openCart();
              }}
              disabled={firstAvailable.stock <= 0}
              className="btn-tactile h-11 shrink-0 rounded-md bg-ink px-6 text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase disabled:opacity-40"
            >
              {firstAvailable.stock <= 0 ? "Sold out" : "Add to bag"}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
