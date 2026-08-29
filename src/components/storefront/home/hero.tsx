"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Magnetic } from "@/components/motion/primitives";
import { cn } from "@/lib/utils";
import { useAudience } from "@/lib/store/audience";
import type { AudienceId } from "@/lib/domain/audience";

/** One stop on the scale. Every field is a real fact about a real product. */
export interface HeroStage {
  id: AudienceId;
  label: string;
  band: string;
  headline: string;
  /** Household roles sit apart from the age ladder. */
  household: boolean;
  accent: string;
  accentSoft: string;
  slug: string;
  name: string;
  image: string;
  alt: string;
  litres: string;
  fits: string | null;
  count: number;
}

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * THE SCALE — the page's thesis, its signature, and the site-wide control.
 *
 * This one slider is also the "shopping for" switch. Dragging it re-themes and
 * re-stages the hero instantly in the browser; letting go commits the choice,
 * which re-renders every server component so the rest of the shop follows.
 *
 * Splitting those two moments matters: committing on every pixel of a drag
 * would fire a server round-trip per frame, so the drag is pure client state
 * and only the release touches the cookie.
 *
 * As the scale travels, the wordmark works like a balance beam pivoting on its
 * own slash — LITTLE shrinks toward the pivot as BIG grows away from it. Both
 * scale *toward* the pivot, so the transform never reflows the line.
 */
export function Hero({ stages }: { stages: HeroStage[] }) {
  const reduced = useReducedMotion();
  const { audience, setAudience } = useAudience();

  const last = stages.length - 1;
  const committed = Math.max(
    0,
    stages.findIndex((s) => s.id === audience)
  );

  // Local index drives the hero; the cookie only catches up on release.
  const [index, setIndex] = useState(audience ? committed : 1);
  const [dragging, setDragging] = useState(false);
  const touchedRef = useRef(false);
  const commitTimer = useRef<number | undefined>(undefined);

  const raw = useMotionValue(index);
  const t = useSpring(raw, { stiffness: 170, damping: 24, mass: 0.6 });
  useEffect(() => {
    raw.set(index);
  }, [index, raw]);

  const p = useTransform(t, [0, last], [0, 1]);

  const littleScale = useTransform(p, [0, 1], [1, 0.62]);
  const bigScale = useTransform(p, [0, 1], [0.62, 1]);
  const littleOpacity = useTransform(p, [0, 0.55, 1], [1, 0.72, 0.3]);
  const bigOpacity = useTransform(p, [0, 0.45, 1], [0.3, 0.72, 1]);
  const slashRotate = useTransform(p, [0, 1], [-12, 12]);
  const plateScale = useTransform(p, [0, 1], [0.8, 1]);

  const stage = stages[index] ?? stages[0];

  // The accent shift is felt before it is read — but it is now carried by the
  // ambient field in CSS rather than a motion template, so there is nothing to
  // compute per frame here.

  /** Paint the theme immediately; commit the cookie once the hand comes off. */
  const preview = useCallback((i: number) => {
    const s = stages[i];
    if (!s) return;
    document.documentElement.setAttribute("data-audience", s.id);
  }, [stages]);

  const commit = useCallback(
    (i: number) => {
      const s = stages[i];
      if (!s || s.id === audience) return;
      window.clearTimeout(commitTimer.current);
      commitTimer.current = window.setTimeout(() => setAudience(s.id), 260);
    },
    [stages, audience, setAudience]
  );

  const move = (i: number, alsoCommit = false) => {
    const next = Math.max(0, Math.min(last, i));
    touchedRef.current = true;
    setIndex(next);
    preview(next);
    if (alsoCommit) commit(next);
  };

  /**
   * One unprompted nudge so the control reads as interactive, then it stops.
   *
   * It deliberately does NOT call preview(): preview paints the whole document
   * for the length of a drag, and a nudge nobody asked for must not leave the
   * site claiming a choice the visitor never made. The hero still re-themes,
   * because the section below carries its own data-audience — though that only
   * became true once the theme selectors stopped being html-qualified, which
   * they were when this comment was first written.
   */
  useEffect(() => {
    if (reduced || audience || stages.length < 2) return;
    const a = window.setTimeout(() => {
      if (!touchedRef.current) setIndex(Math.min(last, 3));
    }, 2200);
    const b = window.setTimeout(() => {
      if (!touchedRef.current) setIndex(1);
    }, 4000);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [reduced, audience, stages.length, last]);

  useEffect(() => () => window.clearTimeout(commitTimer.current), []);

  if (!stage) return null;

  return (
    <section
      data-audience={stage.id}
      className="surface-ink grain relative isolate overflow-hidden"
      aria-labelledby="hero-title"
    >
      {/* The ambient field, in place of the old single blurred blob.
          That blob was a 100px gaussian over a 54vw square whose gradient was
          a motion template — so it re-rasterised on every frame of a slider
          drag, which is the most expensive thing on the page. These lobes draw
          their own falloff, rasterise once, and are moved by the compositor.
          They pick up the audience accent through CSS alone. */}
      <div className="lb-field" data-tone={stage.household ? "warm" : "cool"} aria-hidden="true">
        <div className="lb-field__lobe lb-field__lobe--a" />
        <div className="lb-field__lobe lb-field__lobe--b" />
        <div className="lb-field__lobe lb-field__lobe--c" />
      </div>

      <div className="shell relative grid items-center gap-12 py-14 lg:min-h-[calc(100svh-104px)] lg:grid-cols-12 lg:gap-10 lg:py-12">
        {/* ---------------- type + control ---------------- */}
        <div className="lg:col-span-7">
          <div className="flex items-center gap-4">
            <span className="t-eyebrow text-world-soft">Everyday Carry Goods</span>
            <span className="h-px w-16 bg-[#f2efe9]/20 sm:w-24" aria-hidden="true" />
          </div>

          <h1 id="hero-title" className="mt-7 text-[#f2efe9]">
            <span className="sr-only">
              LITTLE / BIG — everyday carry goods for school, work and travel.
            </span>
            <span
              aria-hidden="true"
              className="flex w-fit items-center font-display font-bold leading-[0.85] tracking-[-0.05em]"
              style={{
                fontSize: "clamp(3rem, 10.4vw, 10rem)",
                // Bricolage sits at the narrow end of its width axis when the
                // axis is requested; pin it wide for the display setting.
                fontVariationSettings: '"wdth" 100, "opsz" 96',
              }}
            >
              <motion.span
                className="block origin-right"
                style={reduced ? undefined : { scale: littleScale, opacity: littleOpacity }}
              >
                Little
              </motion.span>
              <motion.span
                className="block px-[0.14em] text-world-soft"
                style={reduced ? { opacity: 0.85 } : { rotate: slashRotate, opacity: 0.85 }}
              >
                /
              </motion.span>
              <motion.span
                className="block origin-left"
                style={reduced ? undefined : { scale: bigScale, opacity: bigOpacity }}
              >
                Big
              </motion.span>
            </span>
          </h1>

          {/* the stage's own line, swapped as you drag */}
          <div className="relative mt-6 h-[3.4rem] sm:h-[2.6rem]">
            <motion.p
              key={stage.id}
              className="t-lede absolute inset-0 max-w-[40ch] text-[#f2efe9]/65"
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
            >
              {stage.headline}
            </motion.p>
          </div>

          {/* ---------------- the scale ---------------- */}
          <div className="mt-8 max-w-[36rem]">
            <label htmlFor="scale-dial" className="sr-only">
              Choose who you are shopping for
            </label>
            <input
              id="scale-dial"
              type="range"
              min={0}
              max={last}
              step={1}
              value={index}
              onChange={(e) => move(Number(e.target.value), !dragging)}
              onPointerDown={() => {
                setDragging(true);
                touchedRef.current = true;
              }}
              onPointerUp={() => {
                setDragging(false);
                commit(index);
              }}
              onBlur={() => commit(index)}
              aria-valuetext={`${stage.label}, ${stage.band}`}
              className="lb-dial w-full"
            />

            {/* ticks — the scale works by clicking, not only by dragging */}
            <ul className="mt-1 flex justify-between">
              {stages.map((s, i) => {
                const active = i === index;
                return (
                  <li
                    key={s.id}
                    className={cn(
                      "flex min-w-0 justify-center first:justify-start last:justify-end",
                      // Below sm only the chosen stop is labelled, so the
                      // labelled one sizes to its text and the rest share what
                      // is left. Seven labels across 375px collide otherwise.
                      active ? "flex-none sm:flex-1" : "flex-1",
                      s.household && i > 0 && !stages[i - 1].household && "border-l border-[#f2efe9]/15 pl-2"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => move(i, true)}
                      aria-pressed={active}
                      className="group/tick flex flex-col items-center gap-1 px-0.5 py-1"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-2.5 w-px transition-colors duration-300",
                          active ? "bg-[#f2efe9]" : "bg-[#f2efe9]/25"
                        )}
                      />
                      <span
                        className={cn(
                          "text-[0.625rem] font-medium tracking-[0.05em] whitespace-nowrap uppercase transition-colors duration-300 sm:text-[0.6875rem]",
                          active
                            ? "text-[#f2efe9]"
                            : "hidden text-[#f2efe9]/35 group-hover/tick:text-[#f2efe9]/70 sm:block"
                        )}
                      >
                        {s.label}
                      </span>
                      <span
                        className={cn(
                          "hidden text-[0.625rem] tracking-[0.04em] whitespace-nowrap transition-colors duration-300 md:block",
                          active ? "text-world-soft" : "text-[#f2efe9]/25"
                        )}
                      >
                        {s.band}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <p
              className="t-index mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[#f2efe9]/45"
              aria-live="polite"
            >
              <span className="text-[#f2efe9]/80">{stage.name}</span>
              <span className="opacity-40">·</span>
              <span className="text-world-soft">{stage.litres}</span>
              {stage.fits && (
                <>
                  <span className="opacity-40">·</span>
                  <span>{stage.fits}</span>
                </>
              )}
            </p>
          </div>

          {/* ---------------- actions ---------------- */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Magnetic>
              <Link
                href={`/for/${stage.id}`}
                onClick={() => commit(index)}
                className="btn-tactile inline-flex h-12 items-center gap-2 rounded-md bg-[#f2efe9] px-7 text-[0.6875rem] font-semibold tracking-[0.15em] text-ink uppercase transition-colors hover:bg-white"
              >
                Shop {stage.label}
                <span className="tabular-nums opacity-50">{stage.count}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Magnetic>

            <Magnetic>
              <Link
                href="/shop"
                className="btn-tactile inline-flex h-12 items-center rounded-md border border-[#f2efe9]/25 px-7 text-[0.6875rem] font-semibold tracking-[0.15em] text-[#f2efe9] uppercase transition-colors hover:bg-[#f2efe9]/8"
              >
                See everything
              </Link>
            </Magnetic>
          </div>
        </div>

        {/* ---------------- product plate ---------------- */}
        <div className="lg:col-span-5">
          <motion.div
            className="relative mx-auto w-full max-w-[25rem] origin-bottom lg:mr-0 lg:ml-auto"
            style={reduced ? undefined : { scale: plateScale }}
            initial={reduced ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.1 }}
          >
            <div className="relative aspect-4/5 overflow-hidden rounded-lg ring-1 ring-[#f2efe9]/10">
              {stages.map((s, i) => (
                <div
                  key={s.id}
                  aria-hidden={i !== index}
                  className={cn(
                    "absolute inset-0 transition-opacity duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    i === index ? "opacity-100" : "opacity-0"
                  )}
                >
                  <Image
                    src={s.image}
                    alt={i === index ? s.alt : ""}
                    fill
                    sizes="(min-width:1024px) 25rem, 80vw"
                    loading={i <= 1 ? "eager" : "lazy"}
                    fetchPriority={i === index ? "high" : "auto"}
                    className="object-cover"
                  />
                </div>
              ))}
            </div>

            <div className="absolute -bottom-4 left-4 flex items-center gap-3 rounded-md bg-[#f2efe9] px-4 py-2.5 shadow-xl">
              <span className="t-index text-ink/45">{stage.band}</span>
              <Link
                href={`/products/${stage.slug}`}
                className="text-[0.875rem] font-medium text-ink underline-offset-4 hover:underline"
              >
                {stage.name}
              </Link>
            </div>
          </motion.div>
        </div>
      </div>

      <div className="shell relative hidden pb-8 lg:block">
        <span className="t-index inline-flex items-center gap-2 text-[#f2efe9]/30">
          <ArrowDown className="size-3.5" aria-hidden="true" />
          Scroll
        </span>
      </div>
    </section>
  );
}
