"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Eyebrow } from "../bits";

export type RailItem = {
  slug: string;
  label: string;
  sub: string;
  href: string;
  image: string;
  alt: string;
  count: number;
};

/**
 * Category rail — the answer to "where are the wallets?".
 *
 * It is a rail rather than a grid because a rail is honest about there being
 * more than fits: the last card is deliberately cut by the viewport edge. You
 * can throw it with a pointer, nudge it with a trackpad, or tab through it —
 * all three land on the same scroll position, and the hairline underneath
 * reports where you are.
 *
 * Drag is implemented on top of native scroll rather than a transform, so
 * keyboard focus and wheel and trackpad panning keep working for free. The
 * only thing drag adds is a 6px threshold that suppresses the click, so a
 * throw never navigates.
 *
 * There is deliberately no `scroll-snap` and no `scroll-smooth`. Both fight a
 * drag that moves the rail by writing `scrollLeft` directly — snap undoes the
 * write, smooth animates it, and either way the rail stops tracking the
 * pointer. Resting on a partial card is the intended state anyway: a card cut
 * off at the edge is what tells you the row continues.
 */
export function CategoryRail({
  items,
  eyebrow = "Browse by need",
  title = "What are you carrying?",
}: {
  items: RailItem[];
  eyebrow?: string;
  title?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);

  // Pointer-drag state lives in a ref: it changes every mousemove and must not
  // re-render the rail while a throw is in flight.
  const drag = useRef({ active: false, startX: 0, startLeft: 0, moved: 0 });

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setProgress(max > 0 ? el.scrollLeft / max : 0);
  }, []);

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, items.length]);

  const onPointerDown = (e: React.PointerEvent) => {
    // Touch already has native momentum scrolling — hijacking it makes the
    // rail feel worse, not better.
    if (e.pointerType === "touch") return;
    const el = scroller.current;
    if (!el) return;
    drag.current = { active: true, startX: e.clientX, startLeft: el.scrollLeft, moved: 0 };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const el = scroller.current;
    if (!drag.current.active || !el) return;
    const dx = e.clientX - drag.current.startX;
    drag.current.moved = Math.max(drag.current.moved, Math.abs(dx));
    el.scrollLeft = drag.current.startLeft - dx;
  };

  const endDrag = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
  };

  // A throw must not open whatever card the pointer happened to land on.
  const onClickCapture = (e: React.MouseEvent) => {
    if (drag.current.moved > 6) {
      e.preventDefault();
      e.stopPropagation();
    }
    drag.current.moved = 0;
  };

  if (items.length === 0) return null;

  return (
    <section className="py-16 md:py-24" aria-labelledby="cat-title">
      <div className="shell flex flex-wrap items-end justify-between gap-4 pb-8">
        <div>
          <Eyebrow>{eyebrow}</Eyebrow>
          <h2 id="cat-title" className="t-h2 mt-3">
            {title}
          </h2>
        </div>

        {/* Position, not decoration: the line fills as the rail moves. */}
        <div className="hidden w-40 shrink-0 md:block" aria-hidden="true">
          <div className="h-px w-full bg-border">
            <div
              className="h-px bg-world transition-[width] duration-200 ease-out"
              style={{ width: `${Math.max(8, progress * 100)}%` }}
            />
          </div>
          <p className="t-index mt-2 text-muted-foreground">Drag to browse</p>
        </div>
      </div>

      <div
        ref={scroller}
        onScroll={measure}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        className={cn(
          // NO scroll-snap. It was added here to make a stray `snap-start`
          // mean something, and it broke the drag: the browser re-snaps every
          // imperative scrollLeft write, so the rail stopped tracking the
          // pointer. Measured on the live rail — writing 8px jumped to 40, and
          // writes of 16 through 80 moved it not at all.
          //
          // Disabling snap only for the drag fixed the tracking but made the
          // release spring backwards (136 -> 56). Snap is simply the wrong
          // idea here: this rail is built to rest on a partial card, because a
          // cut-off card at the edge is what says the row continues.
          "rail-fade hide-scrollbar overflow-x-auto overscroll-x-contain",
          dragging ? "cursor-grabbing select-none" : "md:cursor-grab"
        )}
      >
        <ul className="index-grid flex w-max gap-4 px-5 md:gap-5 md:px-10 xl:px-14">
          {items.map((it) => (
            <li key={it.slug}>
              <Link
                href={it.href}
                draggable={false}
                className="index-card group/cat relative block w-[14rem] overflow-hidden rounded-md ring-1 ring-black/[0.06] md:w-[17rem]"
              >
                <div className="relative aspect-3/4 overflow-hidden bg-[var(--plate)]">
                  <Image
                    src={it.image}
                    alt={it.alt}
                    fill
                    draggable={false}
                    sizes="(min-width:768px) 17rem, 14rem"
                    className="object-cover transition-transform duration-[1000ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/cat:scale-[1.06]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent"
                  />
                </div>

                <div className="absolute inset-x-0 bottom-0 p-5">
                  <p className="t-index truncate text-[#f2efe9]/65">{it.sub}</p>
                  <h3 className="t-h3 mt-1.5 truncate text-[1.0625rem] text-[#f2efe9]">{it.label}</h3>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase">
                    {it.count} {it.count === 1 ? "piece" : "pieces"}
                    <ArrowUpRight
                      className="size-3.5 transition-transform duration-400 group-hover/cat:translate-x-0.5 group-hover/cat:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
