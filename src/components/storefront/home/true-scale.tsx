"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Eyebrow } from "../bits";

export interface ScaleItem {
  slug: string;
  name: string;
  label: string;
  /** Capacity in litres — what actually drives the drawn size. */
  litres: number;
  /** Real height in cm, used for the drawn proportion. */
  heightCm: number;
  fits: string | null;
  price: number;
  image: string;
  alt: string;
  accent: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * TRUE SCALE — the second signature, and the honest answer to "what size is it?".
 *
 * Every piece is drawn at its genuine height relative to the others, standing on
 * one shared floor line. A shopper can see that a preschool bag is barely half a
 * travel pack without reading a single measurement.
 *
 * This replaces a table of raw centimetres. `30 × 42 × 16 CM` tells almost
 * nobody anything; a silhouette next to a silhouette tells everybody something.
 */
export function TrueScale({ items }: { items: ScaleItem[] }) {
  const [active, setActive] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const railRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  const tallest = Math.max(...items.map((i) => i.heightCm));
  const current = items.find((i) => i.slug === active) ?? null;

  return (
    <section className="relative overflow-hidden py-20 md:py-28" aria-labelledby="scale-title">
      <div className="shell">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-ink/12 pb-6">
          <div>
            <Eyebrow>True scale</Eyebrow>
            <h2 id="scale-title" className="t-h2 mt-3 max-w-[16ch]">
              Actually this big.
            </h2>
          </div>
          <p className="t-lede max-w-[38ch] text-[0.9375rem]">
            Drawn to size against each other, on one floor. Point at any piece to
            see what it holds.
          </p>
        </div>

        {/* the line-up */}
        <div
          ref={railRef}
          className="hide-scrollbar relative mt-12 overflow-x-auto pb-2"
          onMouseLeave={() => setActive(null)}
        >
          {/* the shared floor everything stands on */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-[3.6rem] left-0 h-px bg-ink/15"
          />

          <ul className="relative flex min-w-max items-end gap-5 px-1 md:gap-8">
            {items.map((item) => {
              // Height is the real proportion; nothing here is arbitrary.
              const ratio = item.heightCm / tallest;
              const h = 90 + ratio * 210;
              const isActive = active === item.slug;
              const dimmed = active !== null && !isActive;

              return (
                <li key={item.slug}>
                  <Link
                    href={`/products/${item.slug}`}
                    onMouseEnter={() => setActive(item.slug)}
                    onFocus={() => setActive(item.slug)}
                    className="group/scale block outline-none"
                  >
                    <motion.div
                      className="relative flex flex-col items-center"
                      animate={{
                        opacity: dimmed ? 0.4 : 1,
                        y: isActive && !reduced ? -8 : 0,
                      }}
                      transition={{ duration: 0.42, ease: EASE }}
                    >
                      {/* the capacity, revealed on approach */}
                      <span
                        className={cn(
                          "t-index mb-2 transition-all duration-300",
                          isActive ? "text-world opacity-100" : "opacity-0"
                        )}
                      >
                        {item.litres} L
                      </span>

                      <div
                        className="relative overflow-hidden rounded-md ring-1 ring-black/[0.06] transition-shadow duration-500 group-hover/scale:shadow-[0_18px_44px_-24px_rgba(18,22,28,0.45)]"
                        style={{ height: h, width: h * 0.8 }}
                      >
                        <Image
                          src={item.image}
                          alt={item.alt}
                          fill
                          sizes="240px"
                          className="object-cover"
                        />
                      </div>

                      {/* the floor tick */}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0 h-3 w-px transition-colors duration-300",
                          isActive ? "bg-world" : "bg-ink/20"
                        )}
                      />

                      <span
                        className={cn(
                          "t-index mt-1.5 max-w-[9rem] text-center transition-colors duration-300",
                          isActive ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {item.label}
                      </span>
                    </motion.div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* the readout for whatever is being pointed at */}
        <div className="mt-8 flex min-h-[3.5rem] flex-wrap items-baseline gap-x-5 gap-y-2 border-t border-border pt-5">
          {current ? (
            <motion.div
              key={current.slug}
              className="flex flex-wrap items-baseline gap-x-5 gap-y-2"
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EASE }}
            >
              <Link
                href={`/products/${current.slug}`}
                className="t-h3 text-[1.125rem] underline-offset-4 hover:underline"
              >
                {current.name}
              </Link>
              {current.fits && <span className="t-meta">{current.fits}</span>}
              <span className="text-[0.9375rem] font-medium" data-numeric>
                {formatPKR(current.price)}
              </span>
            </motion.div>
          ) : (
            <p className="t-meta">
              Smallest to largest — {items[0]?.litres} litres up to{" "}
              {items[items.length - 1]?.litres} litres.
            </p>
          )}

          <Link
            href="/shop"
            className="ml-auto inline-flex items-center gap-2 text-[0.875rem] font-medium underline-offset-4 hover:underline"
          >
            Compare everything
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
