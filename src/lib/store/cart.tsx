"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { COMMERCE } from "@/lib/site";

/**
 * Client cart.
 *
 * Lines carry a *snapshot* of everything the cart UI needs, so the storefront
 * never ships the whole catalogue to the browser just to render a drawer.
 * That is also how a real cart behaves — the price you saw is the price in
 * your basket until checkout revalidates it (Phase 2).
 */

export interface CartLine {
  key: string;
  productId: string;
  productSlug: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  colorHex: string;
  sku: string;
  unitPrice: number;
  compareAtPrice?: number;
  image: string;
  quantity: number;
  maxStock: number;
  /** Feeds the "what you're carrying" readout. */
  litres?: number;
  grams?: number;
  addedAt: number;
}

export type AddToCartInput = Omit<CartLine, "key" | "addedAt" | "quantity"> & {
  quantity?: number;
};

interface CartTotals {
  itemCount: number;
  subtotal: number;
  compareAtSubtotal: number;
  savings: number;
  deliveryFee: number;
  discount: number;
  discountCode: string | null;
  total: number;
  freeDeliveryRemaining: number;
  totalLitres: number;
  totalGrams: number;
}

interface CartContextValue {
  lines: CartLine[];
  totals: CartTotals;
  hydrated: boolean;
  isOpen: boolean;
  /** Increments each time a line is added — drives the badge spring. */
  addPulse: number;
  openCart: () => void;
  closeCart: () => void;
  add: (input: AddToCartInput, origin?: DOMRect | null) => void;
  remove: (key: string) => void;
  setQuantity: (key: string, quantity: number) => void;
  clear: () => void;
  applyDiscount: (code: string) => { ok: boolean; message: string };
  removeDiscount: () => void;
  /** Set by the header so the fly-to-cart animation knows where to land. */
  registerCartTarget: (el: HTMLElement | null) => void;
  flight: { src: string; from: DOMRect; id: number } | null;
  clearFlight: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = "lb.cart.v1";
const DISCOUNT_KEY = "lb.cart.discount.v1";

/** Phase-1 discount table. Phase 2: DiscountRepository.getByCode(). */
const DISCOUNTS: Record<string, { type: "percent" | "fixed" | "free_delivery"; value: number; minSubtotal?: number }> = {
  CARRY10: { type: "percent", value: 10, minSubtotal: 5000 },
  FIRSTBELL: { type: "fixed", value: 750, minSubtotal: 6000 },
  FREEDROP: { type: "free_delivery", value: 0 },
};

function readStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    // Private mode, cleared storage, or corrupt JSON — start empty rather than crash.
    return fallback;
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [discountCode, setDiscountCode] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [addPulse, setAddPulse] = useState(0);
  const [flight, setFlight] = useState<CartContextValue["flight"]>(null);
  const cartTargetRef = useRef<HTMLElement | null>(null);
  const flightId = useRef(0);

  // Hydrate after mount so server and client markup match.
  useEffect(() => {
    // Reading a browser-only store (localStorage / matchMedia / an observer) is
    // exactly the case this rule cannot see: the value does not exist during SSR,
    // so it must be read after mount or hydration mismatches. One extra render on
    // mount is the accepted cost.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines(readStored<CartLine[]>(STORAGE_KEY, []));
    setDiscountCode(readStored<string | null>(DISCOUNT_KEY, null));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      /* storage full or blocked — the cart still works for this session */
    }
  }, [lines, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(DISCOUNT_KEY, JSON.stringify(discountCode));
    } catch {
      /* ignore */
    }
  }, [discountCode, hydrated]);

  const add = useCallback((input: AddToCartInput, origin?: DOMRect | null) => {
    const key = `${input.productId}:${input.variantId}`;
    const qty = input.quantity ?? 1;

    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) =>
          l.key === key
            ? { ...l, quantity: Math.min(l.maxStock, l.quantity + qty) }
            : l
        );
      }
      return [
        ...prev,
        { ...input, key, quantity: Math.min(input.maxStock, qty), addedAt: Date.now() },
      ];
    });

    setAddPulse((n) => n + 1);
    if (origin) {
      flightId.current += 1;
      setFlight({ src: input.image, from: origin, id: flightId.current });
    }
  }, []);

  const remove = useCallback((key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setLines((prev) =>
      quantity <= 0
        ? prev.filter((l) => l.key !== key)
        : prev.map((l) =>
            l.key === key ? { ...l, quantity: Math.min(l.maxStock, quantity) } : l
          )
    );
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    setDiscountCode(null);
  }, []);

  const totals = useMemo<CartTotals>(() => {
    const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
    const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    const compareAtSubtotal = lines.reduce(
      (n, l) => n + (l.compareAtPrice ?? l.unitPrice) * l.quantity,
      0
    );

    const rule = discountCode ? DISCOUNTS[discountCode] : undefined;
    const eligible = rule && (!rule.minSubtotal || subtotal >= rule.minSubtotal);

    let discount = 0;
    let freeDelivery = subtotal >= COMMERCE.freeDeliveryThreshold;
    if (eligible && rule) {
      if (rule.type === "percent") discount = Math.round((subtotal * rule.value) / 100);
      else if (rule.type === "fixed") discount = Math.min(subtotal, rule.value);
      else if (rule.type === "free_delivery") freeDelivery = true;
    }

    const deliveryFee = itemCount === 0 || freeDelivery ? 0 : COMMERCE.standardDeliveryFee;

    return {
      itemCount,
      subtotal,
      compareAtSubtotal,
      savings: Math.max(0, compareAtSubtotal - subtotal),
      deliveryFee,
      discount,
      discountCode: eligible ? discountCode : null,
      total: Math.max(0, subtotal - discount + deliveryFee),
      freeDeliveryRemaining: Math.max(0, COMMERCE.freeDeliveryThreshold - subtotal),
      totalLitres: lines.reduce((n, l) => n + (l.litres ?? 0) * l.quantity, 0),
      totalGrams: lines.reduce((n, l) => n + (l.grams ?? 0) * l.quantity, 0),
    };
  }, [lines, discountCode]);

  const applyDiscount = useCallback(
    (code: string) => {
      const c = code.trim().toUpperCase();
      const rule = DISCOUNTS[c];
      if (!rule) return { ok: false, message: "That code is not recognised." };
      const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
      if (rule.minSubtotal && subtotal < rule.minSubtotal) {
        return {
          ok: false,
          message: `Add Rs. ${(rule.minSubtotal - subtotal).toLocaleString("en-PK")} more to use this code.`,
        };
      }
      setDiscountCode(c);
      return { ok: true, message: `${c} applied.` };
    },
    [lines]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      totals,
      hydrated,
      isOpen,
      addPulse,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      add,
      remove,
      setQuantity,
      clear,
      applyDiscount,
      removeDiscount: () => setDiscountCode(null),
      registerCartTarget: (el) => {
        cartTargetRef.current = el;
      },
      flight,
      clearFlight: () => setFlight(null),
    }),
    [lines, totals, hydrated, isOpen, addPulse, add, remove, setQuantity, clear, applyDiscount, flight]
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <FlyToCart flight={flight} targetRef={cartTargetRef} onDone={() => setFlight(null)} />
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Fly-to-cart                                                         */
/* ------------------------------------------------------------------ */

/**
 * The product thumbnail arcs from the button you pressed into the cart icon.
 * Implemented with a Web Animation rather than a React re-render loop so it
 * cannot drop frames behind a busy tree, and skipped entirely under
 * prefers-reduced-motion.
 */
function FlyToCart({
  flight,
  targetRef,
  onDone,
}: {
  flight: { src: string; from: DOMRect; id: number } | null;
  targetRef: React.RefObject<HTMLElement | null>;
  onDone: () => void;
}) {
  const elRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!flight) return;
    const node = elRef.current;
    const target = targetRef.current;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!node || !target || reduced) {
      onDone();
      return;
    }

    const to = target.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (flight.from.left + flight.from.width / 2);
    const dy = to.top + to.height / 2 - (flight.from.top + flight.from.height / 2);

    const anim = node.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1, offset: 0 },
        {
          transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(0.62)`,
          opacity: 1,
          offset: 0.55,
        },
        { transform: `translate(${dx}px, ${dy}px) scale(0.14)`, opacity: 0.15, offset: 1 },
      ],
      { duration: 720, easing: "cubic-bezier(0.42, 0, 0.2, 1)", fill: "forwards" }
    );
    anim.onfinish = onDone;
    return () => anim.cancel();
  }, [flight, targetRef, onDone]);

  if (!flight) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- transient overlay, already-loaded src
    <img
      key={flight.id}
      ref={elRef}
      src={flight.src}
      alt=""
      aria-hidden="true"
      className="pointer-events-none fixed z-[200] rounded-md object-cover shadow-lg"
      style={{
        left: flight.from.left,
        top: flight.from.top,
        width: flight.from.width,
        height: flight.from.height,
      }}
    />
  );
}
