import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  anonCredentials,
  isSupabaseConfigured,
  isUnauthenticatedAdminAllowed,
} from "@/lib/supabase/client";

/**
 * The authorisation check every admin Server Action starts with.
 *
 * ============================ WHY THIS EXISTS ============================
 * `proxy.ts` does not cover Server Actions. Next dispatches a Server Function
 * by the id in the `Next-Action` header, as a POST to whatever route the
 * function was *used* on — so an action imported by an /admin page can be
 * invoked by a POST to `/`, which the ["/admin", "/admin/:path*"] matcher
 * never sees. Next's own docs say it outright, in
 * node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md:
 * "Always verify authentication and authorization inside each Server Function
 * rather than relying on Proxy alone."
 *
 * The admin repositories run on the service-role key, which bypasses RLS
 * entirely. Nothing in 0002_rls.sql defends these functions. This does.
 * ========================================================================
 *
 * Two decisions worth stating:
 *
 *   1. Postgres answers, not TypeScript. `rpc("is_admin")` runs the same
 *      `public.is_admin()` that every RLS policy calls, so the gate and the
 *      database cannot drift apart — a staff member added to `public.admins`
 *      is admitted here for the same reason their rows are visible there.
 *
 *   2. It returns a refusal instead of throwing. A thrown error in a Server
 *      Action reaches the owner as a blank failure with a digest in the
 *      console; "your sign-in expired" is a normal Tuesday and deserves a
 *      sentence. Every caller must therefore *return* what this hands back —
 *      `await requireAdmin()` on its own line is a bug.
 */

/** Shaped so an action can widen it into its own result type. */
export interface AdminRefusal {
  ok: false;
  message: string;
}

const refuse = (message: string): AdminRefusal => ({ ok: false, message });

const NOT_CONFIGURED =
  "The shop is not connected to its database, so this change cannot be saved. Ask your developer to check the deployment.";
const SIGNED_OUT =
  "Your sign-in has expired. Open the admin again, sign in, and make the change once more.";
const NOT_STAFF =
  "That account cannot open the store admin. Ask the owner to grant you access.";
const UNCONFIRMED =
  "We could not confirm your access just now. Check your connection and try again.";

/**
 * Returns `null` when the caller is the shop owner or staff, and a refusal to
 * return to them otherwise. First statement of every admin Server Action.
 */
export async function requireAdmin(): Promise<AdminRefusal | null> {
  if (!isSupabaseConfigured) {
    // Same rule as the proxy, from the same constant: the keyless demo is open
    // on a laptop and closed on a deployed site.
    return isUnauthenticatedAdminAllowed ? null : refuse(NOT_CONFIGURED);
  }

  const { url, anonKey } = anonCredentials();
  const jar = await cookies();

  // Anon key, request-scoped, carrying the caller's own cookies — so this
  // client is exactly as privileged as the person who made the request. The
  // service-role client is never used to decide who someone is.
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
        try {
          for (const { name, value, options } of cookiesToSet) jar.set(name, value, options);
        } catch {
          // Cookies are writable from an action but not from a render. If this
          // ran during a render, the proxy refreshes the same session on the
          // next request and nothing is lost.
        }
      },
    },
  });

  // getUser() revalidates the token with Supabase. getSession() would only
  // decode the cookie the caller sent us, which is the thing an attacker
  // controls — it must never be the basis of an authorisation decision.
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return refuse(SIGNED_OUT);

  const { data: isAdmin, error: rpcError } = await supabase.rpc("is_admin");
  // An unreachable database is not permission. Refuse and say why.
  if (rpcError) return refuse(UNCONFIRMED);
  if (isAdmin !== true) return refuse(NOT_STAFF);

  return null;
}
