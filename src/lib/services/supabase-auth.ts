/**
 * Real admin authentication.
 *
 * This replaces `MockAdminAuth`, which says of itself that it is not security.
 * The difference is where the decision is made: the mock decided in the
 * browser, this decides in Postgres. Everything below is a convenience for the
 * admin UI — the gates that actually hold are `requireAdmin()` inside every
 * admin Server Action, the proxy matcher over /admin/* for page requests, and
 * the RLS policies behind the anon key.
 *
 * Two rules this file exists to keep:
 *
 *   1. The session lives in cookies, not localStorage. `createBrowserClient`
 *      from @supabase/ssr writes it there, which is the only reason the server
 *      can see it at all. Swap it for `createClient` from supabase-js and the
 *      proxy silently starts letting everyone through.
 *
 *   2. Being signed in is not being an admin. A customer account is a valid
 *      Supabase session. The admin claim is checked separately, and a
 *      non-admin who signs in here is signed straight back out.
 */

import { createBrowserClient } from "@supabase/ssr";
import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import { anonCredentials, isSupabaseConfigured } from "@/lib/supabase/client";
import type { AdminAuth, AdminSession } from "./admin-auth";

/**
 * "May this person open the admin?" is answered in exactly one place, and it is
 * not this file: `public.is_admin()` in 0002_rls.sql, reached through
 * `rpc("is_admin")` on the caller's own client. It reads the role from
 * `app_metadata` — which, unlike `user_metadata`, the account holder cannot
 * write — or finds a row in `public.admins`.
 *
 * There used to be a `hasAdminClaim()` here that re-implemented that test in
 * TypeScript and accepted two shapes SQL did not, while rejecting one it did.
 * It is gone. A security predicate written twice disagrees with itself
 * eventually, and this one already had.
 */
async function isAdminAccount(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  // An unanswered question is not a yes.
  return !error && data === true;
}

let browserClient: SupabaseClient | null = null;

/**
 * The browser client that carries the signed-in staff session.
 * `supabase-media.ts` uploads through this same instance on purpose — storage
 * RLS authorises the upload against the signed-in admin, so a second,
 * sessionless client would be rejected by the bucket.
 *
 * ONE PER TAB, ACROSS THE WHOLE APP. Two GoTrue clients sharing a storage key
 * race each other over token refresh and sign the user out mid-session. If
 * `src/lib/supabase/client.ts` also builds one, they must be merged — and it is
 * this one that has to win, because `createClient` from supabase-js keeps the
 * session in localStorage where `proxy.ts` cannot see it.
 */
export function authedBrowserClient(): SupabaseClient {
  if (typeof window === "undefined") {
    throw new Error("authedBrowserClient() is browser-only. Server code builds its own client.");
  }
  const { url, anonKey } = anonCredentials();
  const client = browserClient ?? createBrowserClient(url, anonKey);
  browserClient = client;
  return client;
}

/** What the login screen should collect once it stops asking for one phrase. */
export interface AdminCredentials {
  email: string;
  password: string;
}

/** The Phase 1 login form posts a single string, so `email:password` is parsed
 *  out of it. Emails cannot contain a colon, so the first one is the divider. */
function parseCredential(input: string): AdminCredentials | null {
  const at = input.indexOf(":");
  if (at < 1) return null;
  const email = input.slice(0, at).trim();
  const password = input.slice(at + 1);
  if (!email || !password) return null;
  return { email, password };
}

function displayNameFor(user: User): string {
  const meta = user.user_metadata as Record<string, unknown> | null;
  const named = meta?.full_name ?? meta?.name;
  if (typeof named === "string" && named.trim()) return named.trim();
  // "amina@littlebig.pk" -> "Amina". Better than printing the address twice.
  const local = (user.email ?? "").split("@")[0]?.replace(/[._-]+/g, " ").trim();
  return local ? local.replace(/\b\w/g, (c) => c.toUpperCase()) : "Store admin";
}

function toAdminSession(user: User, session: Session | null): AdminSession {
  return {
    email: user.email ?? "",
    displayName: displayNameFor(user),
    // Derived from the token rather than the clock, so a page reload does not
    // pretend the session started again. JWT seconds, codebase milliseconds.
    signedInAt:
      session?.expires_at && session.expires_in
        ? (session.expires_at - session.expires_in) * 1000
        : Date.now(),
  };
}

/** Supabase error text is written for developers. This is written for the owner. */
function readableReason(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) {
    return "That email and password do not match. Check both and try again.";
  }
  if (m.includes("email not confirmed")) {
    return "This account has not been confirmed yet. Open the link in the invitation email first.";
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Too many attempts. Wait a minute and try again.";
  }
  return "We could not sign you in just now. Check your connection and try again.";
}

class SupabaseAdminAuth implements AdminAuth {
  readonly isDemo = false;

  /**
   * `getSession()` is synchronous in the interface and every Supabase read is
   * not, so the verified session is mirrored here and kept current by
   * `onAuthStateChange`. Nothing above this file changed shape.
   */
  private snapshot: AdminSession | null = null;
  private started = false;

  /**
   * `signIn` accepts the object form as well as the string the Phase 1 screen
   * sends, so the login page can move to proper email and password fields
   * without this file changing. A method taking a wider argument still
   * satisfies `AdminAuth`.
   */
  async signIn(
    credential: string | AdminCredentials
  ): Promise<{ ok: true; session: AdminSession } | { ok: false; reason: string }> {
    if (!isSupabaseConfigured) {
      return { ok: false as const, reason: "Sign-in is not connected yet. Ask your developer." };
    }

    const parsed = typeof credential === "string" ? parseCredential(credential) : credential;
    if (!parsed || !parsed.email.trim() || !parsed.password) {
      return {
        ok: false as const,
        reason: "Type your email and password separated by a colon — you@example.com:yourpassword",
      };
    }

    const supabase = authedBrowserClient();

    let user: User | null = null;
    let session: Session | null = null;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.email.trim(),
        password: parsed.password,
      });
      if (error) return { ok: false as const, reason: readableReason(error.message) };
      user = data.user;
      session = data.session;
    } catch {
      return { ok: false as const, reason: readableReason("network") };
    }

    if (!user || !(await isAdminAccount(supabase))) {
      // A real account, but not staff. Drop the session rather than leave a
      // signed-in customer sitting in front of the admin shell.
      await supabase.auth.signOut();
      this.publish(null);
      return {
        ok: false as const,
        reason: "That account cannot open the store admin. Ask the owner to grant you access.",
      };
    }

    const adminSession = toAdminSession(user, session);
    this.publish(adminSession);
    return { ok: true as const, session: adminSession };
  }

  async signOut(): Promise<void> {
    this.publish(null);
    if (!isSupabaseConfigured) return;
    try {
      await authedBrowserClient().auth.signOut();
    } catch {
      // The cookie is already cleared locally; the proxy will refuse the next
      // request either way.
    }
  }

  getSession(): AdminSession | null {
    if (typeof window === "undefined") return null;
    this.start();
    return this.snapshot;
  }

  /**
   * Started on first read rather than at import, so importing this module from
   * the proxy or a Server Component opens no browser subscription.
   */
  private start() {
    if (this.started || !isSupabaseConfigured) return;
    this.started = true;

    const supabase = authedBrowserClient();
    supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        this.publish(null);
        return;
      }
      // `session.user` is decoded from the cookie the browser holds, so the
      // role on it is not evidence. getUser() asks Supabase, and is_admin()
      // asks Postgres.
      void (async () => {
        const { data, error } = await supabase.auth.getUser();
        const user = error ? null : data.user;
        const admin = user ? await isAdminAccount(supabase) : false;
        this.publish(user && admin ? toAdminSession(user, session) : null);
      })();
    });
  }

  private publish(next: AdminSession | null) {
    this.snapshot = next;
    if (typeof window === "undefined") return;
    // `use-admin-session.ts` subscribes to `storage` for the cross-tab case and
    // relies on sign-in/sign-out re-rendering for its own tab. A refreshed token
    // or a session restored on load arrives through neither, so the same event
    // is raised here — that hook is above the seam and does not change.
    try {
      window.dispatchEvent(new StorageEvent("storage", { key: "lb.admin.session" }));
    } catch {
      /* older browsers: the next render picks the change up anyway */
    }
  }
}

export const supabaseAdminAuth: AdminAuth = new SupabaseAdminAuth();
