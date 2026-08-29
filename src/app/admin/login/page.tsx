"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, TriangleAlert } from "lucide-react";
import { MonogramTile } from "@/components/brand/logo";
import { adminAuth, DEMO_PHRASE } from "@/lib/services/admin-auth";

/**
 * Demo login.
 *
 * The access phrase is printed on this screen on purpose. Hiding a fake
 * password would create the illusion of security where there is none — see the
 * header comment in lib/services/admin-auth.ts.
 *
 * This route sits outside the admin gate so it cannot redirect to itself.
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [phrase, setPhrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in? Go straight through.
  useEffect(() => {
    if (adminAuth.getSession()) router.replace("/admin");
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await adminAuth.signIn(phrase);
    if (result.ok) {
      router.replace("/admin");
    } else {
      setError(result.reason);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-svh place-items-center bg-paper px-4 py-12">
      <div className="w-full max-w-[26rem]">
        <div className="flex items-center gap-3">
          <MonogramTile />
          <div>
            <p className="text-[0.9375rem] font-semibold">LITTLE / BIG</p>
            <p className="text-[0.8125rem] text-muted-foreground">Store admin</p>
          </div>
        </div>

        <div className="mt-8 rounded-lg border border-border bg-white p-6">
          <h1 className="font-display text-[1.5rem] font-semibold tracking-[-0.02em]">
            Log in
          </h1>
          <p className="mt-2 text-[0.9375rem] text-muted-foreground">
            Type the access phrase below to open your store admin.
          </p>

          <form onSubmit={submit} className="mt-6" noValidate>
            <label htmlFor="phrase" className="text-[0.8125rem] font-medium">
              Access phrase
            </label>
            <input
              id="phrase"
              type="password"
              value={phrase}
              onChange={(e) => {
                setPhrase(e.target.value);
                setError(null);
              }}
              autoFocus
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? "phrase-error" : undefined}
              className="mt-2 h-12 w-full rounded-md border border-input bg-white px-3 text-[1rem] outline-none focus-visible:border-ring"
            />

            {error && (
              <p id="phrase-error" role="alert" className="mt-2 text-[0.8125rem] text-destructive">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-tactile mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-ink text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Checking…
                </>
              ) : (
                <>
                  Log in
                  <ArrowRight className="size-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* The phrase, in the open. */}
        <div className="mt-4 rounded-lg border border-dashed border-mango-deep/40 bg-mango/10 p-5">
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-mango-deep" aria-hidden="true" />
            <div>
              <p className="text-[0.875rem] font-medium">This is a demo login</p>
              <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
                It is not real security and it protects no real customer data. The phrase
                is:
              </p>
              <code className="mt-2 inline-block rounded border border-border bg-white px-2.5 py-1 font-mono text-[0.875rem]">
                {DEMO_PHRASE}
              </code>
              <p className="mt-3 text-[0.8125rem] text-muted-foreground">
                Proper email-and-password login arrives with the database in Phase 2.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 text-center">
          <Link
            href="/"
            className="text-[0.875rem] text-muted-foreground underline-offset-4 hover:underline"
          >
            Back to the shop
          </Link>
        </div>
      </div>
    </div>
  );
}
