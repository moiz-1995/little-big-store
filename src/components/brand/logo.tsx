import { cn } from "@/lib/utils";

/**
 * LITTLE / BIG identity.
 *
 * The mark is the name: a short thin bar, a slash, a long thick bar. It says
 * "little / big" without spelling it, survives down to 16px, and prints in one
 * colour on a box, a sticker or a swing tag.
 *
 * The wordmark is set in the display face rather than outlined, so it stays
 * crisp at any size and remains selectable text. Print assets that need
 * outlines live in /public/brand.
 */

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
      <rect x="6" y="42" width="22" height="14" rx="3" />
      <path d="M46 22 L58 22 L40 78 L28 78 Z" />
      <rect x="62" y="36" width="32" height="26" rx="4" />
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

export function Wordmark({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const scale = {
    sm: "text-[0.8125rem] tracking-[0.16em]",
    md: "text-[0.9375rem] tracking-[0.15em]",
    lg: "text-[1.25rem] tracking-[0.14em]",
  }[size];

  return (
    <span
      className={cn(
        "font-display font-semibold uppercase leading-none whitespace-nowrap",
        scale,
        className
      )}
    >
      Little
      <span className="mx-[0.38em] font-normal opacity-45" aria-hidden="true">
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
        "font-display font-semibold uppercase leading-[0.86] tracking-[-0.02em]",
        className
      )}
    >
      <span className="block">Little</span>
      <span className="block opacity-45" aria-hidden="true">
        /
      </span>
      <span className="block">Big</span>
    </span>
  );
}

/** Mark + wordmark, the standard header lockup. */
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
      <Monogram className={cn("h-[1.15em] w-[1.15em]", markClassName)} title="" />
      <Wordmark size={size} />
      <span className="sr-only">LITTLE / BIG — Everyday Carry Goods</span>
    </span>
  );
}
