/**
 * Anon-key configuration, and the one place that decides whether Supabase is
 * connected at all.
 *
 * The anon key is public by design: it ships in the JavaScript bundle and any
 * visitor can read it. Row Level Security is therefore the only thing standing
 * between it and the data, which is why `product_costs`, orders and customers
 * must be unreachable at the database level rather than by anything this file
 * does.
 *
 * The service-role client lives in `./server` and cannot be reached from here
 * by construction — that module imports "server-only".
 *
 * THERE IS NO BROWSER CLIENT HERE, ON PURPOSE. The staff session has to live in
 * cookies, because cookies are the only thing `proxy.ts` and
 * `require-admin.ts` can read on the server. `authedBrowserClient()` in
 * `src/lib/services/supabase-auth.ts` is that client and it is the only one; a
 * second GoTrue instance under the obvious name in this file would keep its
 * session in localStorage where the server cannot see it, and the two would
 * race each other over token refresh. It was here, unused; it is gone.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * True once the owner has pasted their keys. The composition root switches on
 * this, and so does every gate — one exported predicate rather than each
 * caller re-deriving "configured" from whichever variable it happened to
 * remember. Half-configured (a URL with no anon key) is not configured.
 */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/**
 * Whether the admin may be opened with nobody signed in.
 *
 * Without keys there is no auth to check and no customer data to protect — the
 * app is running on the in-memory repositories and locking the owner out of
 * their own demo would be theatre. In production, missing keys are not a demo,
 * they are a deploy with a mistyped environment variable, and the answer to
 * "should the admin be open to the internet" is no. Fail closed off localhost.
 */
export const isUnauthenticatedAdminAllowed =
  !isSupabaseConfigured && process.env.NODE_ENV !== "production";

/** The same two variables, for callers that need the values and not the verdict. */
export function anonCredentials(): { url: string; anonKey: string } {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not set. See .env.example."
    );
  }
  return { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY };
}
