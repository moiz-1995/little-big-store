import { cn } from "@/lib/utils";
import { discountPercent, formatPKR, indexLine, stockState } from "@/lib/format";
import type { Product, ProductSpecs } from "@/lib/domain/types";

/**
 * Small shared pieces of the storefront vocabulary. Kept together because they
 * are the parts that must look identical everywhere they appear — a price on a
 * card and a price on a product page are the same object.
 */

/* ------------------------------------------------------------------ */
/* The Carry Index strip                                               */
/* ------------------------------------------------------------------ */

/**
 * The measured line. Every product on this site states its real dimensions in
 * the same mono voice — it is the structural device that carries actual
 * information rather than decorating the layout.
 */
export function IndexStrip({
  specs,
  max,
  className,
  separator = "·",
}: {
  specs: ProductSpecs;
  max?: number;
  className?: string;
  separator?: string;
}) {
  const parts = indexLine(specs, { max });
  if (parts.length === 0) return null;

  return (
    <p className={cn("t-index text-muted-foreground", className)}>
      {parts.map((p, i) => (
        <span key={p}>
          {i > 0 && <span className="mx-1.5 opacity-40">{separator}</span>}
          {p}
        </span>
      ))}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Price                                                               */
/* ------------------------------------------------------------------ */

export function Price({
  price,
  compareAtPrice,
  size = "md",
  className,
}: {
  price: number;
  compareAtPrice?: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const off = discountPercent(price, compareAtPrice);
  const scale = {
    sm: "text-[0.9375rem]",
    md: "text-lg",
    lg: "text-2xl",
  }[size];

  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("font-medium tracking-tight", scale)} data-numeric>
        {formatPKR(price)}
      </span>
      {off !== null && (
        <>
          <span
            className="text-meta text-muted-foreground line-through decoration-1"
            data-numeric
          >
            {formatPKR(compareAtPrice!)}
          </span>
          <span className="t-index rounded-sm bg-coral/15 px-1.5 py-0.5 text-[0.625rem] text-coral-deep">
            −{off}%
          </span>
        </>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Badges                                                              */
/* ------------------------------------------------------------------ */

const BADGE_LABEL: Record<NonNullable<Product["badge"]>, string> = {
  new: "New",
  bestseller: "Best seller",
  bundle: "Set",
  "last-few": "Last few",
};

export function ProductBadge({
  badge,
  className,
}: {
  badge: NonNullable<Product["badge"]>;
  className?: string;
}) {
  const tone =
    badge === "last-few"
      ? "bg-coral text-white"
      : badge === "bundle"
        ? "bg-sage-deep text-white"
        : badge === "bestseller"
          ? "bg-ink text-[#f2efe9]"
          : "bg-[#f2efe9] text-ink ring-1 ring-ink/12";

  return (
    <span
      className={cn(
        "t-index rounded-sm px-2 py-1 text-[0.625rem] leading-none tracking-[0.14em]",
        tone,
        className
      )}
    >
      {BADGE_LABEL[badge]}
    </span>
  );
}

export function StockPill({
  available,
  threshold,
  className,
}: {
  available: number;
  threshold: number;
  className?: string;
}) {
  const state = stockState(available, threshold);
  const map = {
    in: { dot: "bg-sage-deep", text: "In stock" },
    low: { dot: "bg-mango-deep", text: `Only ${available} left` },
    out: { dot: "bg-muted-foreground", text: "Out of stock" },
  }[state];

  return (
    <span className={cn("inline-flex items-center gap-2 t-index text-muted-foreground", className)}>
      <span className={cn("size-1.5 rounded-full", map.dot)} aria-hidden="true" />
      {map.text}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Section furniture                                                   */
/* ------------------------------------------------------------------ */

export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("t-eyebrow text-muted-foreground", className)}>{children}</p>
  );
}

/**
 * A demo marker. Used anywhere Phase 1 shows something that would be dishonest
 * if it were mistaken for real — reviews, payment status, analytics.
 */
export function DemoChip({ className, children = "Demo" }: { className?: string; children?: React.ReactNode }) {
  return (
    <span
      className={cn(
        "t-index inline-flex items-center gap-1.5 rounded-sm border border-dashed border-current/35 px-2 py-1 text-[0.625rem] text-muted-foreground",
        className
      )}
    >
      <span className="size-1 rounded-full bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}

/** Colour swatch dot — used on cards and in the variant picker. */
export function Swatch({
  hex,
  label,
  selected,
  size = "md",
  className,
}: {
  hex: string;
  label: string;
  selected?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const dim = size === "sm" ? "size-3.5" : "size-5";
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full",
        selected && "ring-1 ring-ink ring-offset-2 ring-offset-[var(--card)]",
        className
      )}
      title={label}
    >
      <span
        className={cn(dim, "rounded-full ring-1 ring-inset ring-black/15")}
        style={{ backgroundColor: hex }}
      />
    </span>
  );
}
