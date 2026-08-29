"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ShoppingBag, Tag, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "@/lib/store/cart";
import { QtyStepper } from "@/components/storefront/cart-drawer";
import { formatPKR } from "@/lib/format";
import { COMMERCE } from "@/lib/site";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * The full-page bag.
 *
 * Same engine as the drawer, more room to breathe — and the same "what you are
 * carrying" arithmetic, which is the readout a carry brand can offer that a
 * generic store cannot.
 */
export default function CartPage() {
  const { lines, totals, hydrated, setQuantity, remove, applyDiscount, removeDiscount } =
    useCart();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!hydrated) {
    return <div className="shell py-24" aria-hidden="true" style={{ minHeight: "60vh" }} />;
  }

  if (lines.length === 0) {
    return (
      <div className="shell py-24">
        <div className="mx-auto max-w-[34rem] rounded-lg border border-dashed border-border px-6 py-16 text-center">
          <ShoppingBag className="mx-auto size-8 text-muted-foreground/50" aria-hidden="true" />
          <h1 className="t-h2 mt-6 text-[1.75rem]">Your bag is empty</h1>
          <p className="t-meta mx-auto mt-3 max-w-[36ch]">
            Start with a bag. The bottle and the lunch box are sized to fit it.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/shop/little-carry"
              className="btn-tactile inline-flex h-11 items-center rounded-md bg-ink px-6 text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
            >
              Shop Little
            </Link>
            <Link
              href="/shop/big-carry"
              className="btn-tactile inline-flex h-11 items-center rounded-md border border-input px-6 text-[0.6875rem] font-semibold tracking-[0.14em] uppercase hover:bg-paper-sunk"
            >
              Shop Big
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const progress = Math.min(100, (totals.subtotal / COMMERCE.freeDeliveryThreshold) * 100);

  return (
    <div className="shell pt-10 pb-24">
      <header className="border-b border-border pb-6">
        <p className="t-eyebrow text-muted-foreground">Your bag</p>
        <h1 className="t-h1 mt-3 text-[clamp(2rem,1.3rem+3vw,3.25rem)]">
          {totals.itemCount} {totals.itemCount === 1 ? "item" : "items"}
        </h1>
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_22rem] lg:gap-16">
        {/* ---------------- lines ---------------- */}
        <ul>
          <AnimatePresence initial={false}>
            {lines.map((line) => (
              <motion.li
                key={line.key}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.32, ease: EASE }}
                className="overflow-hidden border-b border-border"
              >
                <div className="flex gap-5 py-6">
                  <Link
                    href={`/products/${line.productSlug}`}
                    className="shrink-0 overflow-hidden rounded-md ring-1 ring-black/[0.06]"
                  >
                    <Image
                      src={line.image}
                      alt=""
                      width={104}
                      height={130}
                      className="h-[130px] w-[104px] object-cover"
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <Link
                          href={`/products/${line.productSlug}`}
                          className="t-h3 text-[1.0625rem] hover:opacity-70"
                        >
                          {line.productName}
                        </Link>
                        <p className="t-index mt-2 flex items-center gap-2 text-muted-foreground">
                          <span
                            className="size-2.5 rounded-full ring-1 ring-inset ring-black/15"
                            style={{ backgroundColor: line.colorHex }}
                            aria-hidden="true"
                          />
                          {line.variantLabel}
                          <span className="opacity-40">·</span>
                          {line.sku}
                        </p>
                        {(line.litres || line.grams) && (
                          <p className="t-index mt-1.5 text-muted-foreground/70">
                            {line.litres ? `${line.litres} L` : ""}
                            {line.litres && line.grams ? " · " : ""}
                            {line.grams ? `${line.grams} G` : ""}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => remove(line.key)}
                        aria-label={`Remove ${line.productName}`}
                        className="-mt-1 grid size-8 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-4" />
                      </button>
                    </div>

                    <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-4">
                      <QtyStepper
                        value={line.quantity}
                        max={line.maxStock}
                        onChange={(q) => setQuantity(line.key, q)}
                        label={line.productName}
                      />
                      <div className="text-right">
                        <p className="text-[1.0625rem] font-medium" data-numeric>
                          {formatPKR(line.unitPrice * line.quantity)}
                        </p>
                        {line.quantity > 1 && (
                          <p className="t-index mt-0.5 text-muted-foreground" data-numeric>
                            {formatPKR(line.unitPrice)} each
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        {/* ---------------- summary ---------------- */}
        <div className="lg:sticky lg:top-[100px] lg:self-start">
          <div className="rounded-lg border border-border bg-white p-6">
            <h2 className="t-h3 text-[1.0625rem]">Summary</h2>

            <div className="mt-5">
              {totals.freeDeliveryRemaining > 0 ? (
                <p className="t-index text-muted-foreground">
                  {formatPKR(totals.freeDeliveryRemaining)} to free delivery
                </p>
              ) : (
                <p className="t-index text-sage-deep">Free delivery unlocked</p>
              )}
              <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-paper-sunk">
                <motion.div
                  className="h-full rounded-full bg-ink"
                  initial={false}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.55, ease: EASE }}
                />
              </div>
            </div>

            {/* discount */}
            <div className="mt-6">
              {totals.discountCode ? (
                <div className="flex items-center justify-between rounded-md bg-sage/20 px-3 py-2">
                  <span className="t-index flex items-center gap-2 text-sage-deep">
                    <Tag className="size-3.5" aria-hidden="true" />
                    {totals.discountCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      removeDiscount();
                      setMsg(null);
                    }}
                    className="t-index text-muted-foreground underline underline-offset-2"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const r = applyDiscount(code);
                    setMsg({ ok: r.ok, text: r.message });
                    if (r.ok) setCode("");
                  }}
                  className="flex gap-2"
                >
                  <label htmlFor="cart-code" className="sr-only">
                    Discount code
                  </label>
                  <input
                    id="cart-code"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      setMsg(null);
                    }}
                    placeholder="Discount code"
                    className="min-w-0 flex-1 rounded-md border border-input px-3 py-2 text-[0.875rem] outline-none focus-visible:border-ring"
                  />
                  <button
                    type="submit"
                    className="btn-tactile rounded-md border border-input px-4 text-[0.6875rem] font-semibold tracking-[0.12em] uppercase hover:bg-paper-sunk"
                  >
                    Apply
                  </button>
                </form>
              )}
              {msg && (
                <p
                  role="status"
                  className={cn("t-index mt-2", msg.ok ? "text-sage-deep" : "text-destructive")}
                >
                  {msg.text}
                </p>
              )}
            </div>

            <dl className="mt-6 space-y-2 border-t border-border pt-5 text-[0.875rem]">
              <Row label="Subtotal" value={formatPKR(totals.subtotal)} />
              {totals.savings > 0 && (
                <Row label="You save" value={`− ${formatPKR(totals.savings)}`} good />
              )}
              {totals.discount > 0 && (
                <Row label="Discount" value={`− ${formatPKR(totals.discount)}`} good />
              )}
              <Row
                label="Delivery"
                value={totals.deliveryFee === 0 ? "Free" : formatPKR(totals.deliveryFee)}
              />
              <div className="flex items-baseline justify-between border-t border-border pt-3 text-[1.125rem] font-medium">
                <dt>Total</dt>
                <dd data-numeric>{formatPKR(totals.total)}</dd>
              </div>
            </dl>

            {(totals.totalLitres > 0 || totals.totalGrams > 0) && (
              <p className="t-index mt-4 text-muted-foreground">
                Carrying{" "}
                {totals.totalLitres > 0 && (
                  <span className="text-foreground">{Math.round(totals.totalLitres)} L</span>
                )}
                {totals.totalLitres > 0 && totals.totalGrams > 0 && (
                  <span className="mx-1.5 opacity-40">·</span>
                )}
                {totals.totalGrams > 0 && (
                  <span className="text-foreground">
                    {(totals.totalGrams / 1000).toFixed(2)} KG
                  </span>
                )}
              </p>
            )}

            <Link
              href="/checkout"
              className="btn-tactile mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-ink text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase hover:bg-ink-800"
            >
              Checkout
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>

            <p className="t-index mt-4 text-center text-muted-foreground">
              Cash on delivery available
            </p>
          </div>

          <Link
            href="/shop"
            className="mt-4 block text-center text-[0.875rem] text-muted-foreground underline-offset-4 hover:underline"
          >
            Continue shopping
          </Link>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn(good && "text-sage-deep")} data-numeric>
        {value}
      </dd>
    </div>
  );
}
