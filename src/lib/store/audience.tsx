"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from "react";
import { AUDIENCE_BY_ID, AUDIENCE_COOKIE, type AudienceId } from "@/lib/domain/audience";

/**
 * Whose shop is this?
 *
 * The choice is stored in a COOKIE, not localStorage, because the server has to
 * see it — that is what lets the homepage itself render as a toddler homepage
 * instead of shipping the whole catalogue and hiding most of it.
 *
 * The current value is passed down from the server (which already read the
 * cookie for this request), so there is no flash of the wrong theme and no
 * hydration mismatch. Changing it writes the cookie and refreshes the route so
 * every server component re-renders scoped to the new audience.
 */

interface AudienceContextValue {
  audience: AudienceId | null;
  setAudience: (id: AudienceId | null) => void;
  isPicked: boolean;
}

const AudienceContext = createContext<AudienceContextValue | null>(null);

/** One year. Long enough that a returning parent lands back in their shop. */
const MAX_AGE = 60 * 60 * 24 * 365;

export function AudienceProvider({
  children,
  initial,
}: {
  children: React.ReactNode;
  /** Read from the cookie on the server for this request. */
  initial: AudienceId | null;
}) {
  const router = useRouter();

  // Keep the attribute on <html> in step. The server already set it for the
  // first paint; this covers client-side navigations and the switcher.
  useEffect(() => {
    const root = document.documentElement;
    if (initial) root.setAttribute("data-audience", initial);
    else root.removeAttribute("data-audience");
  }, [initial]);

  const setAudience = useCallback(
    (id: AudienceId | null) => {
      // Paint immediately so the theme never lags the click.
      const root = document.documentElement;
      if (id) root.setAttribute("data-audience", id);
      else root.removeAttribute("data-audience");

      document.cookie = id
        ? `${AUDIENCE_COOKIE}=${id};path=/;max-age=${MAX_AGE};samesite=lax`
        : `${AUDIENCE_COOKIE}=;path=/;max-age=0;samesite=lax`;

      // Re-render every server component against the new cookie.
      router.refresh();
    },
    [router]
  );

  const value = useMemo<AudienceContextValue>(
    () => ({ audience: initial, setAudience, isPicked: initial !== null }),
    [initial, setAudience]
  );

  return <AudienceContext.Provider value={value}>{children}</AudienceContext.Provider>;
}

export function useAudience() {
  const ctx = useContext(AudienceContext);
  if (!ctx) throw new Error("useAudience must be used inside <AudienceProvider>");
  return ctx;
}

/** The resolved Audience object, or null when nothing is chosen. */
export function useCurrentAudience() {
  const { audience } = useAudience();
  return audience ? (AUDIENCE_BY_ID.get(audience) ?? null) : null;
}
