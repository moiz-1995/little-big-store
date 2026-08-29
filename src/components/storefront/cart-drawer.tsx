"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus, X, ShoppingBag, ArrowRight, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "@/lib/store/cart";
import { formatPKR } from "@/lib/format";
import { COMMERCE } from "@/lib/site";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * The bag.
 *
 * Beyond the usual totals it reports what you are physically carrying —
 * litres and kilograms — which is the only number a carry-goods brand can
 * offer that a generic store cannot.
 */
export function CartDrawer() {
  const { isOpen, closeCart, lines, totals, setQuantity, remove, applyDiscount, removeDiscount } =
    useCart();

  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeCart();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, closeCart]);

  const progress = Math.min(
    100,
    (totals.subtotal / COMMERCE.freeDeliveryThreshold) * 100
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            className="fixed inset-0 z-[80] bg-ink/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            onClick={closeCart}
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Your bag"
            className="fixed inset-y-0 right-0 z-[81] flex w-[min(94vw,29rem)] flex-col bg-[#f6f4f0]"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.46, ease: EASE }}
          >
            {/* header */}
            <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-border px-5">
              <h2 className="t-h3 text-[1.0625rem]">
                Your bag
                {totals.itemCount > 0 && (
                  <span className="ml-2 text-muted-foreground" data-numeric>
                    {totals.itemCount}
                  </span>
                )}
              </h2>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close bag"
                className="-mr-2 grid size-10 place-items-center rounded-md hover:bg-paper-sunk"
              >
                <X className="size-5" />
              </button>
            </div>

            {lines.length === 0 ? (
              <EmptyBag onClose={closeCart} />
            ) : (
              <>
                {/* free-delivery meter */}
                <div className="shrink-0 border-b border-border px-5 py-3.5">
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

                {/* lines */}
                <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
                  <AnimatePresence initial={false}>
                    {lines.map((line) => (
                      <motion.li
                        key={line.key}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                        transition={{ duration: 0.32, ease: EASE }}
                        className="overflow-hidden border-b border-border/70 last:border-0"
                      >
                        <div className="flex gap-4 py-4">
                          <Link
                            href={`/products/${line.productSlug}`}
                            onClick={closeCart}
                            className="shrink-0 overflow-hidden rounded-md ring-1 ring-black/[0.06]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element -- fixed 72px thumb */}
                            <img
                              src={line.image}
                              alt=""
                              width={72}
                              height={90}
                              className="h-[90px] w-[72px] object-cover"
                            />
                          </Link>

                          <div className="flex min-w-0 flex-1 flex-col">
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={`/products/${line.productSlug}`}
                                onClick={closeCart}
                                className="text-[0.9375rem] leading-snug font-medium hover:opacity-70"
                              >
                                {line.productName}
                              </Link>
                              <button
                                type="button"
                                onClick={() => remove(line.key)}
                                aria-label={`Remove ${line.productName} from your bag`}
                                className="-mt-1 -mr-1 grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground"
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>

                            <p className="t-index mt-1 flex items-center gap-1.5 text-muted-foreground">
                              <span
                                className="size-2.5 rounded-full ring-1 ring-inset ring-black/15"
                                style={{ backgroundColor: line.colorHex }}
                                aria-hidden="true"
                              />
                              {line.variantLabel}
                            </p>

                            <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                              <QtyStepper
                                value={line.quantity}
                                max={line.maxStock}
                                onChange={(q) => setQuantity(line.key, q)}
                                label={line.productName}
                              />
                              <span className="text-[0.9375rem] font-medium" data-numeric>
                                {formatPKR(line.unitPrice * line.quantity)}
                              </span>
                            </div>

                            {line.quantity >= line.maxStock && (
                              <p className="t-index mt-2 text-mango-deep">
                                That is all we have in {line.variantLabel}
                              </p>
                            )}
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>

                {/* footer */}
                <div className="shrink-0 border-t border-border bg-[#f6f4f0] px-5 pt-4 pb-5">
                  {/* carry readout — the brand's own arithmetic */}
                  {(totals.totalLitres > 0 || totals.totalGrams > 0) && (
                    <p className="t-index mb-3 text-muted-foreground">
                      You are carrying{" "}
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

                  {/* discount */}
                  {totals.discountCode ? (
                    <div className="mb-3 flex items-center justify-between rounded-md bg-sage/20 px-3 py-2">
                      <span className="t-index flex items-center gap-2 text-sage-deep">
                        <Tag className="size-3.5" aria-hidden="true" />
                        {totals.discountCode} applied
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          removeDiscount();
                          setCodeMsg(null);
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
                        setCodeMsg({ ok: r.ok, text: r.message });
                        if (r.ok) setCode("");
                      }}
                      className="mb-3 flex gap-2"
                    >
                      <input
                        value={code}
                        onChange={(e) => {
                          setCode(e.target.value);
                          setCodeMsg(null);
                        }}
                        placeholder="Discount code"
                        aria-label="Discount code"
                        className="min-w-0 flex-1 rounded-md border border-input bg-white px-3 py-2 text-[0.875rem] outline-none focus-visible:border-ring"
                      />
                      <button
                        type="submit"
                        className="btn-tactile rounded-md border border-input px-4 text-[0.6875rem] font-semibold tracking-[0.12em] uppercase hover:bg-paper-sunk"
                      >
                        Apply
                      </button>
                    </form>
                  )}
                  {codeMsg && (
                    <p
                      role="status"
                      className={cn(
                        "t-index mb-3 -mt-1",
                        codeMsg.ok ? "text-sage-deep" : "text-destructive"
                      )}
                    >
                      {codeMsg.text}
                    </p>
                  )}

                  <dl className="space-y-1.5 text-[0.875rem]">
                    <Row label="Subtotal" value={formatPKR(totals.subtotal)} />
                    {totals.discount > 0 && (
                      <Row label="Discount" value={`− ${formatPKR(totals.discount)}`} tone="good" />
                    )}
                    <Row
                      label="Delivery"
                      value={totals.deliveryFee === 0 ? "Free" : formatPKR(totals.deliveryFee)}
                    />
                    <div className="flex items-baseline justify-between border-t border-border pt-2.5 text-[1.0625rem] font-medium">
                      <dt>Total</dt>
                      <dd data-numeric>{formatPKR(totals.total)}</dd>
                    </div>
                  </dl>

                  <Link
                    href="/checkout"
                    onClick={closeCart}
                    className="btn-tactile mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-ink text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase transition-colors hover:bg-ink-800"
                  >
                    Checkout
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                  <p className="t-index mt-3 text-center text-muted-foreground">
                    Cash on delivery available
                  </p>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "good";
}) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn(tone === "good" && "text-sage-deep")} data-numeric>
        {value}
      </dd>
    </div>
  );
}

export function QtyStepper({
  value,
  max,
  onChange,
  label,
  size = "sm",
}: {
  value: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "size-8" : "size-10";
  return (
    <div className="inline-flex items-center rounded-md border border-input bg-white">
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        aria-label={`Decrease quantity of ${label}`}
        className={cn(dim, "grid place-items-center rounded-l-md transition-colors hover:bg-paper-sunk")}
      >
        <Minus className="size-3.5" />
      </button>
      <span
        className={cn("min-w-8 text-center text-[0.875rem] font-medium", size === "md" && "min-w-10")}
        data-numeric
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`Increase quantity of ${label}`}
        className={cn(
          dim,
          "grid place-items-center rounded-r-md transition-colors hover:bg-paper-sunk disabled:opacity-30"
        )}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

function EmptyBag({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <ShoppingBag className="size-8 text-muted-foreground/50" aria-hidden="true" />
      <p className="t-h3 mt-5 text-[1.125rem]">Nothing in here yet</p>
      <p className="t-meta mt-2 max-w-[28ch]">
        Start with a bag. The bottle and the lunch box are sized to fit it.
      </p>
      <div className="mt-6 flex w-full max-w-[16rem] flex-col gap-2">
        <Link
          href="/shop/little-carry"
          onClick={onClose}
          className="btn-tactile flex h-11 items-center justify-center rounded-md bg-ink text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
        >
          Shop Little
        </Link>
        <Link
          href="/shop/big-carry"
          onClick={onClose}
          className="btn-tactile flex h-11 items-center justify-center rounded-md border border-input text-[0.6875rem] font-semibold tracking-[0.14em] uppercase hover:bg-paper-sunk"
        >
          Shop Big
        </Link>
      </div>
    </div>
  );
}
