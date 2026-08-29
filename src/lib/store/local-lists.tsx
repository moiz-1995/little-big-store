"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Small localStorage-backed lists: wishlist and recently-viewed.
 * Both are per-browser conveniences, not durable state — they read as empty
 * in private mode and that is the correct behaviour.
 *
 * PHASE 2: the wishlist moves to a `wishlists` table keyed on the signed-in
 * customer, with this hook kept as the anonymous fallback.
 */

function useStoredIds(key: string, cap: number) {
  const [ids, setIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      // Reading a browser-only store (localStorage / matchMedia / an observer) is
      // exactly the case this rule cannot see: the value does not exist during SSR,
      // so it must be read after mount or hydration mismatches. One extra render on
      // mount is the accepted cost.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setIds(JSON.parse(raw));
    } catch {
      /* unavailable storage — stay empty */
    }
    setHydrated(true);
  }, [key]);

  const persist = useCallback(
    (next: string[]) => {
      const capped = next.slice(0, cap);
      setIds(capped);
      try {
        window.localStorage.setItem(key, JSON.stringify(capped));
      } catch {
        /* ignore */
      }
    },
    [key, cap]
  );

  return { ids, hydrated, persist };
}

export function useWishlist() {
  const { ids, hydrated, persist } = useStoredIds("lb.wishlist.v1", 60);

  const toggle = useCallback(
    (productId: string) => {
      persist(ids.includes(productId) ? ids.filter((i) => i !== productId) : [productId, ...ids]);
    },
    [ids, persist]
  );

  return {
    ids,
    hydrated,
    has: (id: string) => ids.includes(id),
    toggle,
    remove: (id: string) => persist(ids.filter((i) => i !== id)),
    clear: () => persist([]),
  };
}

export function useRecentlyViewed(currentProductId?: string) {
  const { ids, hydrated, persist } = useStoredIds("lb.recent.v1", 12);

  useEffect(() => {
    if (!hydrated || !currentProductId) return;
    if (ids[0] === currentProductId) return;
    persist([currentProductId, ...ids.filter((i) => i !== currentProductId)]);
    // `ids` intentionally omitted: re-running on every list change would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, currentProductId]);

  // Exclude the product being viewed from its own "recently viewed" rail.
  return {
    ids: currentProductId ? ids.filter((i) => i !== currentProductId) : ids,
    hydrated,
  };
}
