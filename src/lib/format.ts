import { COMMERCE } from "./site";
import type { OrderStatus, Product, ProductKind, ProductSpecs } from "./domain/types";

/**
 * Money is formatted in exactly one place. Prices are whole rupees — Pakistani
 * retail does not price in paisa, and a trailing ".00" reads as an import.
 */
export function formatPKR(amount: number, opts: { compact?: boolean } = {}): string {
  const n = Math.round(amount);
  if (opts.compact && n >= 1000) {
    const k = n / 1000;
    return `${COMMERCE.currencySymbol} ${k % 1 === 0 ? k : k.toFixed(1)}k`;
  }
  return `${COMMERCE.currencySymbol} ${n.toLocaleString("en-PK")}`;
}

/** Bare number, no symbol — for table cells that carry their own column header. */
export const formatAmount = (n: number) => Math.round(n).toLocaleString("en-PK");

export function discountPercent(price: number, compareAt?: number): number | null {
  if (!compareAt || compareAt <= price) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-PK", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function relativeDays(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return formatDate(iso);
}

/* ------------------------------------------------------------------ */
/* The Carry Index — the measured line that appears under every product */
/* ------------------------------------------------------------------ */

/**
 * Builds the mono spec strip, e.g. "22 L · 31×46×18 CM · 980 G".
 * Only includes facts that actually exist on the product — a missing weight
 * disappears rather than rendering as "0 G".
 */
export function indexLine(specs: ProductSpecs, opts: { max?: number } = {}): string[] {
  const parts: string[] = [];
  if (specs.capacityLitres) parts.push(`${specs.capacityLitres} L`);
  if (specs.volumeMl) parts.push(`${specs.volumeMl} ML`);
  if (specs.dimensionsCm) {
    const { w, h, d } = specs.dimensionsCm;
    // Labelled, because three numbers separated by crosses mean nothing on
    // their own — a shopper should not have to guess which one is the height.
    parts.push(`${w}×${h}×${d} CM (W×H×D)`);
  }
  if (specs.weightGrams) {
    parts.push(specs.weightGrams >= 1000 ? `${(specs.weightGrams / 1000).toFixed(2)} KG` : `${specs.weightGrams} G`);
  }
  if (specs.laptopSizeInches) parts.push(`${specs.laptopSizeInches}" LAPTOP`);
  if (specs.insulationHours) parts.push(`${specs.insulationHours} HR`);
  return opts.max ? parts.slice(0, opts.max) : parts;
}

/**
 * What it actually holds, in words.
 *
 * Raw centimetres tell a shopper nothing — "fits A4 books" tells them whether
 * it works. Every line here is DERIVED from measurements the owner entered, so
 * it can never claim something the specs do not support.
 */
export function fitsLine(specs: ProductSpecs, kind: ProductKind): string | null {
  if (kind === "bottle" && specs.volumeMl) {
    const cups = Math.round(specs.volumeMl / 250);
    return `About ${cups} glass${cups === 1 ? "" : "es"} of water`;
  }

  if (specs.laptopSizeInches) {
    return `Fits a laptop up to ${specs.laptopSizeInches} inches`;
  }

  if (kind === "wallet") {
    if (specs.compartments && specs.compartments >= 8) return "Holds 8 cards and folded notes";
    return "Holds a few cards and a folded note";
  }

  if (kind === "stationery" && specs.dimensionsCm) {
    return specs.dimensionsCm.w >= 20 ? "Takes a full 15 cm ruler" : "Pens, pencils and a sharpener";
  }

  if (kind === "lunch-box") {
    if (specs.capacityLitres && specs.capacityLitres >= 4) return "Takes a lunch box and a piece of fruit";
    return "One meal, kept separate";
  }

  const d = specs.dimensionsCm;
  if (!d) return null;

  // Capacity comparisons anyone can picture, in ascending order of size.
  if (specs.capacityLitres && specs.capacityLitres >= 35) return "Cabin-sized for most airlines";
  if (d.h >= 38 && d.w >= 27) return "Fits A4 folders and school books";
  if (d.h >= 30 && d.w >= 24) return "Fits A4 books lying flat";
  if (specs.capacityLitres && specs.capacityLitres >= 8) return "A day's things, not a week's";
  return null;
}

export const totalStock = (p: Product) => p.variants.reduce((n, v) => n + v.stock, 0);

export type StockState = "in" | "low" | "out";

export function stockState(available: number, threshold: number): StockState {
  if (available <= 0) return "out";
  if (available <= threshold) return "low";
  return "in";
}

export function stockLabel(available: number, threshold: number): string {
  const s = stockState(available, threshold);
  if (s === "out") return "Out of stock";
  if (s === "low") return `Only ${available} left`;
  return "In stock";
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  new: "New",
  contacted: "Contacted",
  confirmed: "Confirmed",
  packing: "Packing",
  ready_to_ship: "Ready to ship",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  return_requested: "Return requested",
  returned: "Returned",
};

/** The happy path, in order. Used by the pipeline board and the tracker. */
export const ORDER_PIPELINE: OrderStatus[] = [
  "new",
  "confirmed",
  "packing",
  "ready_to_ship",
  "shipped",
  "delivered",
];

export const ORDER_STATUS_TONE: Record<OrderStatus, "neutral" | "active" | "good" | "warn" | "bad"> = {
  new: "active",
  contacted: "active",
  confirmed: "active",
  packing: "active",
  ready_to_ship: "active",
  shipped: "active",
  delivered: "good",
  cancelled: "bad",
  return_requested: "warn",
  returned: "warn",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  unpaid: "Unpaid",
  paid: "Paid",
  refunded: "Refunded",
  cod_pending: "Pay on delivery",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cod: "Cash on Delivery",
  bank_transfer: "Bank Transfer",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
  card: "Card",
};

/** LB-1042 — sequential-looking, readable over a phone call. */
export function generateOrderNumber(seed = Date.now()): string {
  return `LB-${1000 + (seed % 9000)}`;
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

export const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Pakistani mobile numbers: 03XX XXXXXXX, optionally +92. */
export function isValidPkPhone(input: string): boolean {
  const digits = input.replace(/[\s-()]/g, "");
  return /^(?:\+92|0092|92|0)?3\d{9}$/.test(digits);
}

export function normalizePkPhone(input: string): string {
  const digits = input.replace(/[\s-()+]/g, "").replace(/^(0092|92)/, "0");
  return digits.startsWith("3") ? `0${digits}` : digits;
}

export const isValidEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}
