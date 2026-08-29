"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, X, ZoomIn, Expand, Move3d } from "lucide-react";
import { Product3DViewer, type Product3DSpec } from "./product-3d";
import { useMorphTarget } from "@/components/motion/morph";
import { cn } from "@/lib/utils";
import type { ProductImage } from "@/lib/domain/types";

/** Magnification on the desktop stage. Source art is 1400px wide, so 2.2× on
 *  a ~620px stage stays inside the native resolution — no soft pixels. */
const ZOOM = 2.2;

/**
 * Product gallery.
 *
 * Desktop  — thumbnail rail, pointer-tracked magnifier at 2.2×, click for
 *            fullscreen. The zoom is a real high-resolution crop rendered as a
 *            background layer, not a CSS upscale of the on-screen image.
 * Tablet   — tap to expand, swipe between shots.
 * Mobile   — swipe rail with snap, tap for fullscreen, pinch and double-tap
 *            to zoom inside it.
 *
 * Fullscreen is a modal dialog: Escape closes, arrows navigate, focus is
 * restored to the trigger, and the counter is announced.
 */
export function ProductGallery({
  images,
  productName,
  spec3D,
  morphName,
}: {
  images: ProductImage[];
  productName: string;
  /** When present, the stage offers a live, turnable 3D view of this colourway. */
  spec3D?: Product3DSpec | null;
  /** Pairs with the grid thumbnail so the image morphs across the navigation. */
  morphName?: string;
}) {
  const [show3D, setShow3D] = useState(false);
  const [index, setIndex] = useState(0);
  const [zooming, setZooming] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const [fullscreen, setFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  // Plays the stage back from wherever the grid card was, when the shopper
  // arrived by clicking one.
  const morphRef = useMorphTarget(morphName);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();

  // Colourway changes swap the image set; snap back to the first shot.
  // The index resets during render so the stage never paints the old shot for
  // a frame; scrolling the rail is a DOM effect and stays in one.
  const key = images.map((i) => i.id).join("|");
  const [imageKey, setImageKey] = useState(key);
  if (imageKey !== key) {
    setImageKey(key);
    setIndex(0);
  }
  useEffect(() => {
    railRef.current?.scrollTo({ left: 0, behavior: "auto" });
  }, [key]);

  const safeIndex = Math.min(index, Math.max(0, images.length - 1));
  const current = images[safeIndex];

  const go = useCallback(
    (delta: number) => {
      setIndex((i) => {
        const n = images.length;
        return n === 0 ? 0 : (i + delta + n) % n;
      });
    },
    [images.length]
  );

  function onStageMove(e: React.MouseEvent<HTMLDivElement>) {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return;
    setOrigin({
      x: ((e.clientX - r.left) / r.width) * 100,
      y: ((e.clientY - r.top) / r.height) * 100,
    });
  }

  // Keep the mobile rail's active dot in sync with the scroll position.
  function onRailScroll() {
    const el = railRef.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index) setIndex(i);
  }

  if (images.length === 0) return null;

  return (
    <div className="lg:flex lg:gap-5">
      {/* ---------------- thumbnails (desktop) ---------------- */}
      <div
        className="hide-scrollbar hidden shrink-0 lg:block lg:max-h-[38rem] lg:w-[5.25rem] lg:overflow-y-auto"
        role="group"
        aria-label={`${productName} images`}
      >
        <ul className="flex flex-col gap-2.5">
          {images.map((img, i) => (
            <li key={img.id}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show image ${i + 1} of ${images.length}: ${img.alt}`}
                aria-current={i === safeIndex}
                className={cn(
                  "relative block w-full overflow-hidden rounded-md ring-1 transition-all duration-300",
                  i === safeIndex
                    ? "ring-2 ring-ink"
                    : "opacity-70 ring-black/[0.06] hover:opacity-100"
                )}
              >
                <div className="relative aspect-4/5" style={{ backgroundColor: img.tone }}>
                  <Image
                    src={img.src}
                    alt=""
                    fill
                    sizes="84px"
                    className="object-cover"
                  />
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* ---------------- stage ---------------- */}
      <div className="min-w-0 flex-1">
        {/* desktop stage with magnifier */}
        <div className="relative hidden lg:block">
          <div
            ref={(el) => {
              stageRef.current = el;
              morphRef(el);
            }}
            onMouseEnter={() => !reduced && !show3D && setZooming(true)}
            onMouseLeave={() => setZooming(false)}
            onMouseMove={onStageMove}
            className="relative aspect-4/5 max-h-[38rem] w-full overflow-hidden rounded-lg ring-1 ring-black/[0.06]"
            style={{ backgroundColor: current.tone }}
          >
            <Image
              src={current.src}
              alt={current.alt}
              fill
              sizes="(min-width:1280px) 44vw, 50vw"
              loading={safeIndex === 0 ? "eager" : "lazy"}
              fetchPriority={safeIndex === 0 ? "high" : "auto"}
              className={cn(
                "object-cover transition-opacity duration-300",
                zooming ? "opacity-0" : "opacity-100"
              )}
            />

            {/* the magnified crop — a real 2.2× view of the source file */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 transition-opacity duration-300",
                zooming ? "opacity-100" : "opacity-0"
              )}
              style={{
                backgroundImage: `url(${current.src})`,
                backgroundRepeat: "no-repeat",
                backgroundSize: `${ZOOM * 100}% ${ZOOM * 100}%`,
                backgroundPosition: `${origin.x}% ${origin.y}%`,
              }}
            />

            {show3D && spec3D && (
              <Product3DViewer spec={spec3D} />
            )}

            {!show3D && (
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setFullscreen(true)}
                aria-label="Open image at full size"
                className="absolute inset-0 cursor-zoom-in"
              />
            )}

            {spec3D && (
              <button
                type="button"
                onClick={() => setShow3D((v) => !v)}
                aria-pressed={show3D}
                className={cn(
                  "absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.6875rem] font-semibold tracking-[0.1em] uppercase backdrop-blur-sm transition-colors",
                  show3D ? "bg-[#f2efe9] text-ink" : "bg-ink/78 text-[#f2efe9] hover:bg-ink"
                )}
              >
                <Move3d className="size-3.5" aria-hidden="true" />
                {show3D ? "Photos" : "View in 3D"}
              </button>
            )}

            {!show3D && (
              <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-ink/78 px-3 py-1.5 text-[0.6875rem] font-medium tracking-[0.1em] text-[#f2efe9] uppercase backdrop-blur-sm">
                <ZoomIn className="size-3.5" aria-hidden="true" />
                {zooming ? "Click to expand" : "Hover to zoom"}
              </span>
            )}

            <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-ink/78 px-2.5 py-1 text-[0.6875rem] font-medium text-[#f2efe9] tabular-nums backdrop-blur-sm">
              {safeIndex + 1} / {images.length}
            </span>
          </div>

          <p className="t-index mt-3 text-muted-foreground">{roleLabel(current.role)}</p>
        </div>

        {/* mobile / tablet swipe rail */}
        <div className="lg:hidden">
          <div
            ref={railRef}
            onScroll={onRailScroll}
            className="hide-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-lg"
            role="group"
            aria-label={`${productName} images — swipe to browse`}
          >
            {images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => {
                  setIndex(i);
                  setFullscreen(true);
                }}
                aria-label={`Open image ${i + 1} of ${images.length} at full size`}
                className="relative w-full shrink-0 snap-center"
                style={{ backgroundColor: img.tone }}
              >
                <div className="relative aspect-4/5 w-full">
                  <Image
                    src={img.src}
                    alt={img.alt}
                    fill
                    sizes="(min-width:1024px) 1px, 100vw"
                    loading={i === 0 ? "eager" : "lazy"}
                    className="object-cover"
                  />
                </div>
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div className="flex gap-1.5" role="tablist" aria-label="Choose image">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  role="tab"
                  aria-selected={i === safeIndex}
                  aria-label={`Image ${i + 1}`}
                  onClick={() => {
                    railRef.current?.scrollTo({
                      left: i * (railRef.current?.clientWidth ?? 0),
                      behavior: "smooth",
                    });
                    setIndex(i);
                  }}
                  className="grid h-9 w-6 place-items-center"
                >
                  <span
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300",
                      i === safeIndex ? "w-5 bg-ink" : "w-1.5 bg-ink/25"
                    )}
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input px-3 text-[0.6875rem] font-semibold tracking-[0.1em] uppercase"
            >
              <Expand className="size-3.5" aria-hidden="true" />
              Full size
            </button>
          </div>
        </div>
      </div>

      <Lightbox
        open={fullscreen}
        images={images}
        index={safeIndex}
        productName={productName}
        onClose={() => {
          setFullscreen(false);
          triggerRef.current?.focus();
        }}
        onIndex={setIndex}
        onStep={go}
      />
    </div>
  );
}

function roleLabel(role: ProductImage["role"]): string {
  return {
    front: "Front",
    angled: "Three-quarter",
    back: "Back",
    interior: "Inside",
    detail: "Detail",
    lifestyle: "In use",
    scale: "Dimensions",
  }[role];
}

/* ------------------------------------------------------------------ */
/* Fullscreen                                                          */
/* ------------------------------------------------------------------ */

function Lightbox({
  open,
  images,
  index,
  productName,
  onClose,
  onIndex,
  onStep,
}: {
  open: boolean;
  images: ProductImage[];
  index: number;
  productName: string;
  onClose: () => void;
  onIndex: (i: number) => void;
  onStep: (d: number) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  /** Mirrors `pointers.size > 0` as state, so render can react to it. */
  const [interacting, setInteracting] = useState(false);
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  const panStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const lastTap = useRef(0);

  const reset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  // Switching image drops any zoom and pan. Done during render so the new shot
  // never appears for a frame still zoomed into the previous one's crop.
  const [zoomedIndex, setZoomedIndex] = useState(index);
  if (zoomedIndex !== index) {
    setZoomedIndex(index);
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onStep(1);
      else if (e.key === "ArrowLeft") onStep(-1);
      else if (e.key === "Home") onIndex(0);
      else if (e.key === "End") onIndex(images.length - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, onStep, onIndex, images.length]);

  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y);

  function onPointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setInteracting(true);

    if (pointers.current.size === 2) {
      const [p1, p2] = [...pointers.current.values()];
      pinchStart.current = { dist: dist(p1, p2), scale };
    } else if (pointers.current.size === 1) {
      panStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };

      // double-tap toggles 2× at the tapped point
      const now = Date.now();
      if (now - lastTap.current < 300) {
        if (scale > 1) reset();
        else setScale(2);
      }
      lastTap.current = now;
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2 && pinchStart.current) {
      const [p1, p2] = [...pointers.current.values()];
      const next = (dist(p1, p2) / pinchStart.current.dist) * pinchStart.current.scale;
      setScale(Math.min(4, Math.max(1, next)));
    } else if (pointers.current.size === 1 && panStart.current && scale > 1) {
      setOffset({
        x: panStart.current.ox + (e.clientX - panStart.current.x),
        y: panStart.current.oy + (e.clientY - panStart.current.y),
      });
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const start = panStart.current;
    const wasSingle = pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;

    // A horizontal flick at 1× changes image.
    if (wasSingle && start && scale === 1) {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) onStep(dx < 0 ? 1 : -1);
    }
    if (pointers.current.size === 0) {
      panStart.current = null;
      setInteracting(false);
    }
    if (scale === 1) setOffset({ x: 0, y: 0 });
  }

  const img = images[index];

  return (
    <AnimatePresence>
      {open && img && (
        <motion.div
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} — image ${index + 1} of ${images.length}`}
          className="fixed inset-0 z-[90] flex flex-col bg-ink/97 outline-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
        >
          {/* top bar */}
          <div className="flex shrink-0 items-center justify-between px-4 py-3 md:px-6">
            <span
              className="t-index text-[#f2efe9]/70"
              aria-live="polite"
              data-numeric
            >
              {index + 1} / {images.length}
              <span className="mx-2 opacity-40">·</span>
              {roleLabel(img.role)}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close full-size view"
              className="grid size-11 place-items-center rounded-full text-[#f2efe9] transition-colors hover:bg-[#f2efe9]/10"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* stage */}
          <div
            className="relative min-h-0 flex-1 touch-none select-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={() => (scale > 1 ? reset() : setScale(2))}
            style={{ cursor: scale > 1 ? "grab" : "zoom-in" }}
          >
            <div
              className="absolute inset-0 flex items-center justify-center p-3 md:p-8"
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                // While a finger is down the transform must track it exactly;
                // once released it eases. Read from state, not the pointer ref —
                // a ref read during render is not reactive and would go stale.
                transition: interacting ? "none" : "transform 260ms cubic-bezier(0.16,1,0.3,1)",
              }}
            >
              <div className="relative h-full w-full">
                <Image
                  src={img.src}
                  alt={img.alt}
                  fill
                  sizes="100vw"
                  className="object-contain"
                  draggable={false}
                />
              </div>
            </div>

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => onStep(-1)}
                  aria-label="Previous image"
                  className="absolute top-1/2 left-2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-[#f2efe9]/10 text-[#f2efe9] backdrop-blur-sm transition-colors hover:bg-[#f2efe9]/20 md:left-5"
                >
                  <ChevronLeft className="size-6" />
                </button>
                <button
                  type="button"
                  onClick={() => onStep(1)}
                  aria-label="Next image"
                  className="absolute top-1/2 right-2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-[#f2efe9]/10 text-[#f2efe9] backdrop-blur-sm transition-colors hover:bg-[#f2efe9]/20 md:right-5"
                >
                  <ChevronRight className="size-6" />
                </button>
              </>
            )}
          </div>

          {/* filmstrip */}
          <div className="hide-scrollbar shrink-0 overflow-x-auto px-4 py-4 md:px-6">
            <ul className="mx-auto flex w-max gap-2">
              {images.map((im, i) => (
                <li key={im.id}>
                  <button
                    type="button"
                    onClick={() => onIndex(i)}
                    aria-label={`Show image ${i + 1}`}
                    aria-current={i === index}
                    className={cn(
                      "relative block h-16 w-[3.25rem] overflow-hidden rounded transition-all duration-300",
                      i === index ? "ring-2 ring-[#f2efe9]" : "opacity-45 hover:opacity-80"
                    )}
                  >
                    <Image src={im.src} alt="" fill sizes="52px" className="object-cover" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="t-index mt-3 text-center text-[#f2efe9]/35">
              Pinch or double-tap to zoom · Arrow keys to browse
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
