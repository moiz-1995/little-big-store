"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface WorldPanel {
  world: "little" | "big";
  title: string;
  line: string;
  count: number;
  href: string;
  image: string;
  alt: string;
  chips: string[];
}

/**
 * The LITTLE → BIG transition, section two.
 *
 * A diptych that redistributes itself: the side you point at takes 62% of the
 * width and lifts its copy in, the other recedes and cools. On touch there is
 * no hover, so both halves stay equal and the whole panel is simply a link —
 * the layout does not depend on a gesture that will not arrive.
 */
export function WorldSplit({ panels }: { panels: [WorldPanel, WorldPanel] }) {
  const [active, setActive] = useState<"little" | "big" | null>(null);

  return (
    <section aria-label="Shop by world" className="relative">
      <div className="flex flex-col md:h-[min(78vh,44rem)] md:flex-row">
        {panels.map((p) => {
          const isActive = active === p.world;
          const isDimmed = active !== null && !isActive;

          return (
            <Link
              key={p.world}
              href={p.href}
              data-world={p.world}
              onMouseEnter={() => setActive(p.world)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(p.world)}
              onBlur={() => setActive(null)}
              className={cn(
                "group/panel relative isolate flex min-h-[26rem] flex-1 overflow-hidden outline-none md:min-h-0",
                "transition-[flex-grow] duration-[750ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
              )}
              style={{ flexGrow: isActive ? 1.62 : isDimmed ? 0.78 : 1 }}
            >
              <Image
                src={p.image}
                alt={p.alt}
                fill
                sizes="(min-width:768px) 55vw, 100vw"
                className={cn(
                  "-z-10 object-cover transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                  isActive ? "scale-[1.06]" : "scale-100"
                )}
              />

              {/* legibility scrim, warmed or cooled by world */}
              <div
                aria-hidden="true"
                className={cn(
                  "-z-10 absolute inset-0 transition-opacity duration-700",
                  "bg-gradient-to-t from-ink/85 via-ink/35 to-ink/10",
                  isDimmed ? "opacity-95" : "opacity-80"
                )}
              />
              <div
                aria-hidden="true"
                className={cn(
                  "-z-10 absolute inset-0 mix-blend-soft-light transition-opacity duration-700",
                  p.world === "little" ? "bg-mango" : "bg-sky",
                  isActive ? "opacity-40" : "opacity-15"
                )}
              />

              <div className="mt-auto flex w-full flex-col p-7 md:p-10">
                <div className="flex items-center gap-3">
                  <span className="t-eyebrow text-[#f2efe9]/70">{p.title}</span>
                  <span className="t-index text-[#f2efe9]/40">{p.count} pieces</span>
                </div>

                <h2 className="t-h2 mt-4 max-w-[16ch] text-[#f2efe9]">{p.line}</h2>

                {/* chips slide in on approach */}
                <div
                  className={cn(
                    "mt-5 flex flex-wrap gap-2 transition-all duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    isActive
                      ? "translate-y-0 opacity-100"
                      : "opacity-100 md:translate-y-3 md:opacity-0"
                  )}
                >
                  {p.chips.map((c) => (
                    <span
                      key={c}
                      className="t-index rounded-full border border-[#f2efe9]/25 px-3 py-1.5 text-[#f2efe9]/80"
                    >
                      {c}
                    </span>
                  ))}
                </div>

                <span className="mt-7 inline-flex items-center gap-2 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase">
                  Shop {p.title}
                  <ArrowRight
                    className={cn(
                      "size-4 transition-transform duration-500",
                      isActive && "translate-x-1"
                    )}
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
