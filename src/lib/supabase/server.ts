import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase clients.
 *
 * ======================== READ THE FIRST LINE ========================
 * `import "server-only"` is the boundary. Any client component that imports
 * this module — directly, or through a repository, or through anything that
 * imports a repository — fails the build instead of shipping the service-role
 * key to a browser. Do not remove it, and do not re-export anything from here
 * through a file that carries "use client".
 * =====================================================================
 *
 * Two clients, deliberately not interchangeable:
 *
 *   supabaseServer()  anon key, RLS applies. Everything the storefront reads.
 *   supabaseAdmin()   service-role key, RLS bypassed. Writes, and the handful
 *                     of admin reads that need columns the anon key must never
 *                     see (`products.cost_price`).
 *
 * Reaching for the admin client "because it is easier" removes every database
 * guarantee at once, so each use of it should be a decision.
 */

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`);
  }
  return value;
}

/**
 * Env is read statically so the bundler cannot be talked into inlining a name
 * we did not intend, and so a missing variable fails loudly at first use
 * rather than producing a client that 401s on every query.
 */
const supabaseUrl = () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);

const SERVER_AUTH = {
  // There is no browser here to keep a session in, and a background refresh
  // timer in a request-scoped runtime is a leak.
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

let anonClient: SupabaseClient | undefined;
let adminClient: SupabaseClient | undefined;

/** Anon-key client for server rendering. Sees exactly what a visitor may see. */
export function supabaseServer(): SupabaseClient {
  anonClient ??= createClient(
    supabaseUrl(),
    required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    SERVER_AUTH
  );
  return anonClient;
}

/**
 * Service-role client. Bypasses RLS entirely — treat every call site as
 * privileged code and never hand its results straight to a client component.
 */
export function supabaseAdmin(): SupabaseClient {
  // "server-only" already fails the build for a client import. This catches the
  // runtime case it cannot see: a server module dragged into the browser by a
  // bundler alias or a test harness.
  if (typeof window !== "undefined") {
    throw new Error("supabaseAdmin() was called in a browser. The service-role key is server-only.");
  }
  // A tripwire, not a check: if this name ever exists, someone has published
  // the service-role key to every visitor and needs to hear about it now.
  if (process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY exists. The service-role key must never carry a NEXT_PUBLIC_ prefix — rotate it and rename the variable to SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  adminClient ??= createClient(
    supabaseUrl(),
    required("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
    SERVER_AUTH
  );
  return adminClient;
}

/** Whether writes are possible at all. Read screens can run without it. */
export const hasServiceRole = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
