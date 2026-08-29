"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import { cn } from "@/lib/utils";
import { useEnergy } from "@/components/motion/primitives";

export type StripItem = {
  slug: string;
  name: string;
  image: string;
  alt: string;
  tone: string;
};

/**
 * THE RANGE, MOVING.
 *
 * A grid shows you twelve products. This shows you all of them, and it never
 * stops, so the breadth of the range is the thing you feel rather than a number
 * you read. Two rows travel in opposite directions; scrolling accelerates them
 * and reverses them, so the page has a background that is alive without being
 * decoration — every frame of it is a product you can click.
 *
 * It also earns its keep as the honest test of the catalogue: if two builds are
 * secretly the same mesh, a strip of them going past at speed is where you will
 * notice, faster than any contact sheet.
 *
 * Cost control, because this runs every frame:
 *  - the loop pauses when off-screen and when the tab is hidden
 *  - reduced motion pins it still and leaves a plain, readable row
 *  - images are lazy and small; this is a texture, not a gallery
 */
const wrap = (min: number, max: number, v: number) => {
  const range = max - min;
  return ((((v - min) % range) + range) % range) + min;
};

function StripRow({
  items,
  direction,
  baseVelocity,
  velocityFactor,
}: {
  items: StripItem[];
  direction: 1 | -1;
  baseVelocity: number;
  velocityFactor: ReturnType<typeof useMotionValue<number>>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const blockRef = useRef<HTMLDivElement>(null);
  const [copies, setCopies] = useState(2);

  const baseX = useMotionValue(0);
  const unitWidth = useMotionValue(0);
  const dirRef = useRef<number>(direction);
  const liveRef = useRef({ inView: true, visible: true });
  const reduced = useReducedMotion();

  useEffect(() => {
    const container = containerRef.current;
    const block = blockRef.current;
    if (!container || !block) return;

    const measure = () => {
      const cw = container.offsetWidth || 0;
      const bw = block.scrollWidth || 0;
      unitWidth.set(bw);
      // Enough copies to cover the viewport twice over, so the seam is never
      // on screen at either end of the travel.
      setCopies(bw > 0 ? Math.max(2, Math.ceil(cw / bw) + 1) : 2);
    };
    measure();

    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(block);

    const io = new IntersectionObserver(([e]) => {
      liveRef.current.inView = e.isIntersecting;
    });
    io.observe(container);

    const onVis = () => {
      liveRef.current.visible = document.visibilityState === "visible";
    };
    document.addEventListener("visibilitychange", onVis, { passive: true });
    onVis();

    return () => {
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [unitWidth, items.length]);

  const x = useTransform([baseX, unitWidth], ([v, bw]) => {
    const width = Number(bw) || 1;
    return `${-wrap(0, width, Number(v) || 0)}px`;
  });

  useAnimationFrame((_, delta) => {
    if (reduced) return;
    const { inView, visible } = liveRef.current;
    if (!inView || !visible) return;

    const bw = unitWidth.get();
    if (bw <= 0) return;

    const vf = velocityFactor.get();
    const boost = 1 + Math.min(4, Math.abs(vf));
    // Scrolling up runs the strip backwards. It makes the page feel like one
    // mechanism rather than a video playing behind the content.
    if (Math.abs(vf) > 0.1) dirRef.current = direction * (vf >= 0 ? 1 : -1);

    const perSecond = (bw * baseVelocity) / 100;
    baseX.set(baseX.get() + dirRef.current * perSecond * boost * (delta / 1000));
  });

  return (
    <div ref={containerRef} className="rail-fade w-full overflow-hidden">
      <motion.div className="inline-flex transform-gpu will-change-transform" style={{ x }}>
        {Array.from({ length: copies }).map((_, copy) => (
          <div
            key={copy}
            ref={copy === 0 ? blockRef : null}
            aria-hidden={copy !== 0}
            className="inline-flex shrink-0 items-center gap-3 pr-3 md:gap-4 md:pr-4"
          >
            {items.map((item) => (
              <Link
                key={`${copy}-${item.slug}`}
                href={`/products/${item.slug}`}
                tabIndex={copy === 0 ? 0 : -1}
                aria-hidden={copy !== 0}
                className="group/strip relative block size-[8.5rem] shrink-0 overflow-hidden rounded-md ring-1 ring-black/[0.06] md:size-[11rem]"
                style={{ backgroundColor: item.tone }}
              >
                <Image
                  src={item.image}
                  alt={copy === 0 ? item.alt : ""}
                  fill
                  loading="lazy"
                  sizes="(min-width:768px) 11rem, 8.5rem"
                  className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/strip:scale-[1.06]"
                />
                <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-ink/75 to-transparent px-2.5 pt-6 pb-2 text-[0.625rem] font-medium tracking-[0.06em] text-[#f2efe9] uppercase opacity-0 transition-opacity duration-300 group-hover/strip:opacity-100">
                  {item.name}
                </span>
              </Link>
            ))}
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export function RangeStrip({ items, className }: { items: StripItem[]; className?: string }) {
  const { scrollY } = useScroll();
  const velocity = useVelocity(scrollY);
  const smooth = useSpring(velocity, { damping: 50, stiffness: 400 });
  const velocityFactor = useTransform(smooth, (v) => {
    const sign = v < 0 ? -1 : 1;
    return sign * Math.min(5, (Math.abs(v) / 1000) * 5);
  });
  const energy = useEnergy();

  if (items.length < 4) return null;

  // Split so the two rows never show the same product side by side.
  const half = Math.ceil(items.length / 2);
  const top = items.slice(0, half);
  const bottom = items.slice(half).concat(items.slice(0, 2));

  return (
    <section
      aria-label="Everything we make"
      className={cn("overflow-hidden border-y border-border bg-[var(--paper-sunk)] py-10 md:py-14", className)}
    >
      <div className="shell pb-7">
        <p className="t-index text-muted-foreground">The whole range</p>
        <h2 className="t-h2 mt-2 max-w-[24ch]">
          {items.length} pieces. Not one of them the same shape.
        </h2>
      </div>

      {/* The strip is edge-to-edge on purpose — a rail that stops at the
          content margin reads as a component; one that runs off both sides
          reads as a shelf that continues past the window. */}
      <div className="flex flex-col gap-3 md:gap-4">
        <StripRow
          items={top}
          direction={1}
          baseVelocity={2.2 + energy * 2.4}
          velocityFactor={velocityFactor}
        />
        <StripRow
          items={bottom}
          direction={-1}
          baseVelocity={1.8 + energy * 2.2}
          velocityFactor={velocityFactor}
        />
      </div>
    </section>
  );
}
