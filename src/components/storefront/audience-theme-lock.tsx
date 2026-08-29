"use client";

import { useEffect, useRef } from "react";
import { useAudience } from "@/lib/store/audience";
import type { AudienceId } from "@/lib/domain/audience";

/**
 * Landing directly on /for/[audience] adopts that audience for the whole shop.
 *
 * Without this, opening a shared link would show that stage's page while the
 * header, homepage and cart still belonged to whoever the visitor last chose.
 * Arriving on an audience page is an explicit enough signal to switch.
 *
 * Guarded by a ref so it fires once per mount: `setAudience` refreshes the
 * route, and refreshing must not re-trigger the switch.
 */
export function AudienceThemeLock({ audience }: { audience: AudienceId }) {
  const { audience: current, setAudience } = useAudience();
  const applied = useRef(false);

  useEffect(() => {
    if (applied.current || current === audience) return;
    applied.current = true;
    setAudience(audience);
  }, [audience, current, setAudience]);

  return null;
}
