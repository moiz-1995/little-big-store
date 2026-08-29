/**
 * DEVELOPMENT-ONLY ADMIN AUTH.
 *
 * ============================ READ THIS ============================
 * This is NOT authentication. It gates a demo UI so the admin screens can be
 * navigated and reviewed. It runs entirely in the browser, stores a flag in
 * sessionStorage, and protects nothing. Any visitor can bypass it with
 * devtools, and that is fine because there is no backend and no real data
 * behind it.
 *
 * There is deliberately no password in this file. The access phrase is read
 * from NEXT_PUBLIC_ADMIN_DEMO_PHRASE, documented in .env.example, and falls
 * back to a value that is printed on the login screen itself — because
 * hiding a fake password would only create the illusion of security.
 *
 * PHASE 2: replace `MockAdminAuth` with `SupabaseAdminAuth`:
 *   - Supabase Auth email+password, admin role claim
 *   - server-side session check in a `proxy.ts` matcher over /admin/*
 *   - RLS policies so the anon key cannot read orders or cost prices
 * The `AdminAuth` interface below does not change.
 * ===================================================================
 */

export interface AdminSession {
  email: string;
  displayName: string;
  signedInAt: number;
}

export interface AdminAuth {
  /** Never throws; returns a reason the UI can show. */
  signIn(phrase: string): Promise<{ ok: true; session: AdminSession } | { ok: false; reason: string }>;
  signOut(): Promise<void>;
  getSession(): AdminSession | null;
  readonly isDemo: boolean;
}

const SESSION_KEY = "lb.admin.demo-session.v1";

/** Printed on the login screen. Not a secret — see the header comment. */
export const DEMO_PHRASE =
  process.env.NEXT_PUBLIC_ADMIN_DEMO_PHRASE || "little-big-demo";

class MockAdminAuth implements AdminAuth {
  readonly isDemo = true;

  async signIn(phrase: string) {
    // A short delay so the loading state is real rather than decorative.
    await new Promise((r) => setTimeout(r, 350));

    if (!phrase.trim()) {
      return { ok: false as const, reason: "Enter the demo access phrase to continue." };
    }
    if (phrase.trim() !== DEMO_PHRASE) {
      return { ok: false as const, reason: "That phrase does not match. It is shown below the form." };
    }

    const session: AdminSession = {
      email: "owner@littlebig.pk",
      displayName: "Store Owner",
      signedInAt: Date.now(),
    };
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      /* session survives in memory for this page only */
    }
    return { ok: true as const, session };
  }

  async signOut() {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }

  getSession(): AdminSession | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as AdminSession) : null;
    } catch {
      return null;
    }
  }
}

export const adminAuth: AdminAuth = new MockAdminAuth();
