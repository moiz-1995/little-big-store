"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { AdminShell } from "./shell";
import { useHasAdminSession } from "./use-admin-session";

/**
 * DEMO GATE — not security.
 *
 * This checks a sessionStorage flag in the browser so the admin screens can be
 * reviewed without being wide open to a casual visitor. It protects nothing:
 * the pages are still server-rendered and anyone determined can bypass it.
 * That is acceptable only because there is no real customer data behind it.
 *
 * PHASE 2 replaces this with a server-side check — a `proxy.ts` matcher over
 * /admin/* validating a Supabase session and an admin role claim, plus RLS so
 * the anon key cannot read orders or cost prices even if a page leaked.
 * See BACKEND_INTEGRATION_PLAN.md.
 */
/** The one admin route that must never be gated — it is how you get in. */
const LOGIN_PATH = "/admin/login";

export function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLogin = pathname === LOGIN_PATH;
  /** null until the browser store has been read, then true/false. */
  const hasSession = useHasAdminSession();

  useEffect(() => {
    // The login screen lives under /admin, so it is wrapped by this gate too.
    // Without this guard it redirects to itself and the form never renders.
    if (isLogin) return;

    if (hasSession === false) {
      router.replace(LOGIN_PATH);
    }
  }, [hasSession, router, isLogin]);

  // Rendered bare: no sidebar, no demo banner, no session required.
  if (isLogin) return <>{children}</>;

  if (hasSession === null) {
    return (
      <div className="grid min-h-svh place-items-center bg-paper" aria-busy="true">
        <span className="sr-only">Checking your access</span>
        <div className="h-1 w-40 overflow-hidden rounded-full bg-paper-sunk">
          <div className="lb-indeterminate h-full w-1/3 rounded-full bg-ink" />
        </div>
      </div>
    );
  }

  if (!hasSession) {
    return (
      <div className="grid min-h-svh place-items-center bg-paper">
        <p className="text-[0.9375rem] text-muted-foreground">Taking you to the login screen…</p>
      </div>
    );
  }

  return <AdminShell>{children}</AdminShell>;
}
