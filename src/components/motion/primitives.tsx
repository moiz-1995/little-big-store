"use client";

import {
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Motion primitives.
 *
 * House rules: transforms and opacity only, one deliberate moment per
 * viewport, and every effect collapses to "already finished" under
 * prefers-reduced-motion.
 *
 * IMPORTANT — why these do not use `whileInView`:
 * a scroll reveal that never fires leaves real content at opacity 0 forever.
 * That happened here: percentage viewport margins produced observers that
 * never reported, and an entire section stayed invisible. Everything below is
 * therefore built on one explicit IntersectionObserver with pixel margins,
 * and it FAILS VISIBLE — if the observer is missing, throws, or simply never
 * reports while the element is on screen, a timer reveals it anyway.
 */

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * MOTION ENERGY — the persona switch, applied to movement.
 *
 * globals.css sets `--energy` seven times, once per audience: 1 for a toddler
 * down to 0.45 for the work range. Until now nothing read it, so choosing an
 * audience changed the accent colour and the corner radius and left the motion
 * identical — which is why the persona switch didn't feel like one.
 *
 * Reading it here makes the toddler shop bounce and the work shop settle: the
 * same components travel further, run longer and overshoot more at the young
 * end of the scale. One CSS token, the whole page's temperament.
 *
 * The value lives on <html>, is written before first paint by the bootstrap
 * script in layout.tsx, and changes when the hero slider commits — so this
 * watches the attribute rather than sampling once.
 */
export function useEnergy(): number {
  const [energy, setEnergy] = useState(0.7);

  useEffect(() => {
    const read = () => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue("--energy");
      const n = Number.parseFloat(raw);
      // No audience chosen yet means no --energy is set; 0.7 is mid-scale.
      setEnergy(Number.isFinite(n) && n > 0 ? n : 0.7);
    };
    read();

    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-audience"] });
    return () => mo.disconnect();
  }, []);

  return energy;
}

/**
 * Energy shapes three things at once, and they have to move together or the
 * result reads as sloppy rather than lively: how far something travels, how
 * long it takes, and how much it overshoots at the end.
 */
function energyMotion(energy: number, baseY: number) {
  return {
    y: baseY * (0.55 + energy * 0.75),
    duration: 0.52 + energy * 0.34,
    // A springier tail at the young end, a flat settle at the working end.
    ease: [0.16, 1 + energy * 0.14, 0.3, 1] as const,
  };
}

function useReveal<T extends HTMLElement>(once = true) {
  const ref = useRef<T>(null);
  // Must start identically on server and client — `IntersectionObserver` does
  // not exist during SSR, so branching on it here would be a hydration
  // mismatch. The no-observer case is handled in the effect instead.
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // No observer at all → reveal. Never hide what we cannot later show.
    if (typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShown(true);
      return;
    }

    let io: IntersectionObserver | null = null;
    try {
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              setShown(true);
              if (once) io?.disconnect();
            } else if (!once) {
              setShown(false);
            }
          }
        },
        // Pixel margins only. A small bottom inset starts the reveal just
        // before the element is fully on screen.
        { rootMargin: "0px 0px -56px 0px", threshold: 0.01 }
      );
      io.observe(el);
    } catch {
      // The observer could not be constructed. Reveal rather than leave real
      // content invisible — the failure this whole hook exists to avoid.
      setShown(true);
      return;
    }

    // Safety net: if the element is on screen and nothing has fired, reveal it.
    const timer = window.setTimeout(() => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) setShown(true);
    }, 900);

    return () => {
      io?.disconnect();
      window.clearTimeout(timer);
    };
  }, [once]);

  return { ref, shown };
}

/* ------------------------------------------------------------------ */
/* Reveal — the workhorse scroll entrance                              */
/* ------------------------------------------------------------------ */

export function Reveal({
  children,
  className,
  delay = 0,
  y = 22,
  once = true,
  as: As = "div",
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  once?: boolean;
  as?: "div" | "section" | "li" | "span";
}) {
  const reduced = useReducedMotion();
  const { ref, shown } = useReveal<HTMLDivElement>(once);
  const energy = useEnergy();
  const MotionTag = motion[As] as typeof motion.div;
  const m = energyMotion(energy, y);

  return (
    <MotionTag
      ref={ref}
      className={className}
      initial={false}
      animate={reduced || shown ? { opacity: 1, y: 0 } : { opacity: 0, y: m.y }}
      transition={{
        duration: m.duration,
        // Stagger tightens as the range gets older, so a toddler grid cascades
        // and a work grid arrives almost together.
        delay: shown ? delay * (0.6 + energy * 0.8) : 0,
        ease: m.ease,
      }}
    >
      {children}
    </MotionTag>
  );
}

/* ------------------------------------------------------------------ */
/* MaskReveal — a wipe rather than a fade                              */
/* ------------------------------------------------------------------ */

export function MaskReveal({
  children,
  className,
  delay = 0,
  direction = "up",
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "down" | "left";
}) {
  const reduced = useReducedMotion();
  const { ref, shown } = useReveal<HTMLDivElement>(true);

  const hidden = {
    up: "inset(100% 0% 0% 0%)",
    down: "inset(0% 0% 100% 0%)",
    left: "inset(0% 100% 0% 0%)",
  }[direction];

  return (
    <motion.div
      ref={ref}
      className={cn("overflow-hidden", className)}
      initial={false}
      animate={{
        clipPath: reduced || shown ? "inset(0% 0% 0% 0%)" : hidden,
      }}
      transition={{ duration: 1.05, delay: shown ? delay : 0, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* SplitLines — headline entrance, one line at a time                  */
/* ------------------------------------------------------------------ */

export function SplitLines({
  lines,
  className,
  lineClassName,
  delay = 0,
  stagger = 0.09,
}: {
  lines: React.ReactNode[];
  className?: string;
  lineClassName?: string;
  delay?: number;
  stagger?: number;
}) {
  const reduced = useReducedMotion();
  const { ref, shown } = useReveal<HTMLSpanElement>(true);
  const visible = reduced || shown;

  return (
    <span ref={ref} className={cn("block", className)}>
      {lines.map((line, i) => (
        <span key={i} className="block overflow-hidden">
          <motion.span
            className={cn("block", lineClassName)}
            initial={false}
            animate={{ y: visible ? "0%" : "108%" }}
            transition={{
              duration: 0.9,
              delay: visible ? delay + i * stagger : 0,
              ease: EASE,
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Parallax — restrained. Max ~40px of travel, never a scroll-jack.    */
/* ------------------------------------------------------------------ */

export function useParallax(distance = 40): {
  ref: React.RefObject<HTMLDivElement | null>;
  y: MotionValue<number>;
} {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [distance, -distance]);
  return { ref, y };
}

export function Parallax({
  children,
  className,
  distance = 40,
}: {
  children: React.ReactNode;
  className?: string;
  distance?: number;
}) {
  const { ref, y } = useParallax(distance);
  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Magnetic — cursor attraction on pointer devices only                */
/* ------------------------------------------------------------------ */

export function Magnetic({
  children,
  className,
  strength = 0.28,
}: {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const x = useSpring(0, { stiffness: 260, damping: 22, mass: 0.4 });
  const y = useSpring(0, { stiffness: 260, damping: 22, mass: 0.4 });

  // Only where there is a real pointer — magnetism on touch is just jitter.
  useEffect(() => {
    // Reading a browser-only store (localStorage / matchMedia / an observer) is
    // exactly the case this rule cannot see: the value does not exist during SSR,
    // so it must be read after mount or hydration mismatches. One extra render on
    // mount is the accepted cost.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnabled(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);

  if (reduced || !enabled) {
    return <span className={cn("inline-block", className)}>{children}</span>;
  }

  return (
    <motion.span
      ref={ref}
      className={cn("inline-block", className)}
      style={{ x, y }}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        x.set((e.clientX - (r.left + r.width / 2)) * strength);
        y.set((e.clientY - (r.top + r.height / 2)) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.span>
  );
}

/* ------------------------------------------------------------------ */
/* Marquee — CSS-driven so it costs nothing on the main thread         */
/* ------------------------------------------------------------------ */

export function Marquee({
  children,
  speed = 38,
  reverse = false,
  className,
  pauseOnHover = true,
}: {
  children: React.ReactNode;
  speed?: number;
  reverse?: boolean;
  className?: string;
  pauseOnHover?: boolean;
}) {
  return (
    <div className={cn("group/marquee relative flex w-full overflow-hidden", className)}>
      {[0, 1].map((i) => (
        <div
          key={i}
          // The second track is a visual duplicate; screen readers read one.
          aria-hidden={i === 1}
          className={cn(
            "flex shrink-0 items-center will-change-transform",
            pauseOnHover && "group-hover/marquee:[animation-play-state:paused]",
            reverse
              ? "animate-[lb-marquee-rev_linear_infinite]"
              : "animate-[lb-marquee_linear_infinite]"
          )}
          style={{ animationDuration: `${speed}s` }}
        >
          {children}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CountUp                                                             */
/* ------------------------------------------------------------------ */

export function CountUp({
  to,
  duration = 1.4,
  className,
  format = (n) => Math.round(n).toLocaleString("en-PK"),
}: {
  to: number;
  duration?: number;
  className?: string;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  // Starts at the target, so a missed observer shows the real number.
  const [value, setValue] = useState(to);
  const ran = useRef(false);

  useEffect(() => {
    if (reduced || !inView || ran.current) return;
    ran.current = true;
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / (duration * 1000));
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setValue(to * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setValue(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, to, duration, reduced]);

  return (
    <span ref={ref} className={className} data-numeric>
      {format(value)}
    </span>
  );
}
