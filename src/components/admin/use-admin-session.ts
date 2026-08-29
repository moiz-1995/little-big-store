"use client";

import { useSyncExternalStore } from "react";
import { adminAuth } from "@/lib/services/admin-auth";

/**
 * The demo session lives in sessionStorage — a store outside React. Reading it
 * in an effect and calling setState causes the cascading render that
 * react-hooks/set-state-in-effect warns about, so it is read through
 * useSyncExternalStore instead.
 *
 * Both snapshots deliberately return primitives. `adminAuth.getSession()`
 * JSON.parses on every call and hands back a fresh object, so returning it
 * straight from getSnapshot would fail the Object.is check React runs each
 * render and spin forever.
 */
function subscribe(onStoreChange: () => void) {
  // Same-tab writes go through signIn/signOut, which already re-render the
  // tree that called them. `storage` only covers the cross-tab case.
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

/** `null` until the browser store has been read — server render and hydration. */
export function useHasAdminSession(): boolean | null {
  return useSyncExternalStore<boolean | null>(
    subscribe,
    () => adminAuth.getSession() !== null,
    () => null
  );
}

/** `""` until the browser store has been read. */
export function useAdminDisplayName(): string {
  return useSyncExternalStore<string>(
    subscribe,
    () => adminAuth.getSession()?.displayName ?? "",
    () => ""
  );
}
