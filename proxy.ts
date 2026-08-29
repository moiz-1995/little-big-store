import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  anonCredentials,
  isSupabaseConfigured,
  isUnauthenticatedAdminAllowed,
} from "@/lib/supabase/client";

/**
 * The admin gate for pages.
 *
 * Next 16 renamed `middleware` to `proxy`; the file must sit at the project
 * root, beside `src`, and export either a default function or one named
 * `proxy`. Setting `runtime` here throws — proxy already runs on Node.
 *
 * WHAT THIS DOES NOT COVER: Server Actions. Next dispatches a Server Function
 * by the `Next-Action` header as a POST to whatever route it is used on, so an
 * action can be invoked on a path this matcher never sees. The 401 below is a
 * courtesy for the ones that do arrive here; the check that actually holds is
 * `requireAdmin()` at the top of each action. See `src/lib/services/require-admin.ts`.
 *
 * On the matcher, and the redirect loop it is easy to write here: the matcher
 * covers every /admin route *including* the login screen, and the login screen
 * is let through in code below. Excluding it in the pattern instead is how you
 * end up with a regex that also quietly excludes a route you meant to protect.
 * `/admin` is listed separately from `/admin/:path*` so the index page cannot
 * fall through a zero-segment edge case in path matching.
 */

const LOGIN_PATH = "/admin/login";

function isOpen(pathname: string): boolean {
  return pathname === LOGIN_PATH || pathname.startsWith(`${LOGIN_PATH}/`);
}

/** Carries any refreshed auth cookies onto a response we are returning instead
 *  of the pass-through one. Dropping them signs the user out mid-session. */
function withCookiesFrom(target: NextResponse, source: NextResponse): NextResponse {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie);
  return target;
}

/**
 * Missing keys in production is not a demo, it is a broken deploy — one
 * unpromoted Vercel variable away from serving the admin panel to the internet
 * with no sign-in at all. Everything under the matcher is refused flat,
 * *including* the login screen, which could not sign anyone in without those
 * keys anyway. Refusing rather than redirecting is also what keeps this out of
 * a loop with `isOpen`.
 */
function misconfigured(): NextResponse {
  return new NextResponse(
    "The store admin is unavailable: this deployment is missing its Supabase keys.",
    { status: 503, headers: { "cache-control": "no-store" } }
  );
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Rebuilt by `setAll` below whenever Supabase rotates the session, so a
  // refreshed token reaches the browser rather than expiring in place.
  let response = NextResponse.next({ request });

  if (!isSupabaseConfigured) {
    // One shared constant with the Server Action guard and the composition
    // root, so "is this thing configured" cannot be answered two ways.
    return isUnauthenticatedAdminAllowed ? response : misconfigured();
  }

  const { url, anonKey } = anonCredentials();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // getUser() revalidates the token with Supabase. getSession() would only
  // decode the cookie the browser sent us, which is precisely the thing an
  // attacker controls — it must never be the basis of an authorisation
  // decision on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isAdmin = false;
  if (user) {
    // Postgres decides. `public.is_admin()` in 0002_rls.sql is the same
    // function every RLS policy calls, so this gate cannot admit someone the
    // database would refuse, or turn away a staff member added to
    // public.admins. A predicate written twice, once here in TypeScript and
    // once in SQL, disagrees with itself eventually — it already did.
    const { data } = await supabase.rpc("is_admin");
    isAdmin = data === true;
  }

  if (isOpen(pathname)) {
    // Signed in already? Skip the form. Safe from looping because /admin only
    // sends people back here when `isAdmin` is false.
    return isAdmin
      ? withCookiesFrom(NextResponse.redirect(new URL("/admin", request.url)), response)
      : response;
  }

  if (isAdmin) return response;

  // A Server Action arrives as a POST to the page it lives on. Redirecting one
  // hands React an HTML document where it expects an action result, so it gets
  // a status it can report instead.
  if (request.headers.get("next-action")) {
    return withCookiesFrom(new NextResponse("Not authorised.", { status: 401 }), response);
  }

  const login = new URL(LOGIN_PATH, request.url);
  // Same-origin by construction, and only ever an /admin path, so this cannot
  // be turned into an open redirect.
  login.searchParams.set("next", `${pathname}${search}`);
  return withCookiesFrom(NextResponse.redirect(login), response);
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
