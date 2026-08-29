import { cn } from "@/lib/utils";

/**
 * LITTLE / BIG identity.
 *
 * THE MARK: two arches standing on one floor line.
 *
 * It is the brand's own argument rather than a decoration. Everything this
 * shop sells is the same object at a different size, and the only honest way
 * to show a difference in size is to put both things on the same ground — which
 * is exactly what the TrueScale section on the homepage does with the real
 * catalogue. The mark is that section, reduced until it fits in 16 pixels.
 *
 * The arch is a bag seen head-on: flat base, soft shoulders. Two of them, one
 * a little over half the height of the other, so the size difference is the
 * first thing you read and the only thing you need to.
 *
 * They are deliberately chunky rather than tall and narrow. Slimmer arches
 * looked more refined at 150px and read as headstones at 20px; widening them
 * keeps them reading as objects, and keeps the two distinguishable from each
 * other once the mark is favicon-sized.
 *
 * The previous mark was a thin bar, a slash and a thick bar. On paper it was
 * "little / big"; on screen the eye read a dash, a slash and an equals sign,
 * so the header appeared to open with punctuation. Bars lying down read as
 * marks of punctuation; forms standing up read as objects. That is the whole
 * difference.
 *
 * Drawn on one 100×100 grid, in one colour, with no strokes — so it prints on
 * a swing tag, embroiders on a strap, and survives a favicon.
 */

const FLOOR_Y = 78;

/** A bag silhouette: flat base, shoulders rounded to a half-round top. */
function archPath(x: number, w: number, top: number) {
  const r = w / 2;
  return `M${x},${FLOOR_Y} L${x},${top + r} A${r},${r} 0 0 1 ${x + r},${top} L${x + w - r},${top} A${r},${r} 0 0 1 ${x + w},${top + r} L${x + w},${FLOOR_Y} Z`;
}

export function Monogram({
  className,
  title = "LITTLE / BIG",
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={title}
      className={cn("h-8 w-8", className)}
      fill="currentColor"
    >
      {/* little */}
      <path d={archPath(10, 28, 48)} />
      {/* big */}
      <path d={archPath(46, 44, 18)} />
      {/* The shared floor. Without it these are two shapes; with it they are
          two things being compared, which is the entire point. It sits two
          units clear of the bases — touching, it merges into one blob and the
          gap between the arches turns into a notch. */}
      <rect x="6" y={FLOOR_Y + 2} width="88" height="6.5" rx="3.25" />
    </svg>
  );
}

/** The mark inside a filled tile — for avatars, app icons and admin chrome. */
export function MonogramTile({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-ink text-[#f2efe9]",
        className
      )}
    >
      <Monogram className="h-5 w-5" />
    </span>
  );
}

/**
 * The wordmark.
 *
 * Set rather than outlined, so it stays crisp at any size and stays selectable
 * text. The slash is the pivot the whole brand turns on, so it is given real
 * space either side and held back in weight — it separates the two words, it
 * does not compete with them.
 */
export function Wordmark({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const scale = {
    sm: "text-[0.8125rem] tracking-[0.155em]",
    md: "text-[0.9375rem] tracking-[0.145em]",
    lg: "text-[1.25rem] tracking-[0.13em]",
  }[size];

  return (
    <span
      className={cn(
        "font-display leading-none font-semibold whitespace-nowrap uppercase",
        scale,
        className
      )}
      style={{ fontVariationSettings: '"wdth" 100' }}
    >
      Little
      <span className="mx-[0.34em] font-normal opacity-40" aria-hidden="true">
        /
      </span>
      Big
    </span>
  );
}

/** Stacked lockup — for the footer, packaging and anywhere with vertical room. */
export function WordmarkStacked({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-display leading-[0.86] font-semibold tracking-[-0.02em] uppercase",
        className
      )}
      style={{ fontVariationSettings: '"wdth" 100' }}
    >
      <span className="block">Little</span>
      <span className="block opacity-40" aria-hidden="true">
        /
      </span>
      <span className="block">Big</span>
    </span>
  );
}

/**
 * Mark + wordmark, the standard header lockup.
 *
 * The mark is optically aligned to the wordmark's baseline rather than its box:
 * the floor line in the mark and the baseline of the type are the same line, so
 * the lockup sits on one edge instead of two.
 */
export function LogoLockup({
  className,
  markClassName,
  size = "md",
}: {
  className?: string;
  markClassName?: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Monogram
        className={cn("h-[1.45em] w-[1.45em] shrink-0", markClassName)}
        title=""
      />
      <Wordmark size={size} />
      <span className="sr-only">LITTLE / BIG — Everyday Carry Goods</span>
    </span>
  );
}
