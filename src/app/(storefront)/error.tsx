"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Storefront error boundary.
 *
 * A shopper does not need the stack trace, so they get a way forward instead.
 * The detail goes to the console (and, in Phase 2, to the error reporter).
 */
export default function StorefrontError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[storefront]", error);
  }, [error]);

  return (
    <div className="shell flex min-h-[60vh] flex-col justify-center py-24">
      <div className="max-w-[36rem]">
        <p className="t-eyebrow text-muted-foreground">Something broke</p>
        <h1 className="t-h1 mt-4 text-[clamp(1.75rem,1.3rem+2.4vw,3rem)]">
          That did not load.
        </h1>
        <p className="t-lede mt-5 max-w-[44ch]">
          Our fault, not yours. Try again — and if it keeps happening, message us and we
          will sort your order out by hand.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={reset}
            className="btn-tactile inline-flex h-12 items-center rounded-md bg-ink px-7 text-[0.6875rem] font-semibold tracking-[0.15em] text-[#f2efe9] uppercase"
          >
            Try again
          </button>
          <Link
            href="/"
            className="btn-tactile inline-flex h-12 items-center rounded-md border border-input px-7 text-[0.6875rem] font-semibold tracking-[0.15em] uppercase hover:bg-paper-sunk"
          >
            Back home
          </Link>
          <Link
            href="/contact"
            className="inline-flex h-12 items-center text-[0.875rem] underline-offset-4 hover:underline"
          >
            Contact us
          </Link>
        </div>

        {error.digest && (
          <p className="t-index mt-8 text-muted-foreground/70">
            Reference {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
