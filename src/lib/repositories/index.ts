import { mockRepositories } from "./mock";
import type { Repositories } from "./types";

/**
 * Composition root.
 *
 * PHASE 2 — this is the whole switch:
 *
 *   import { supabaseRepositories } from "./supabase";
 *   export const repo: Repositories = process.env.NEXT_PUBLIC_SUPABASE_URL
 *     ? supabaseRepositories
 *     : mockRepositories;
 *
 * Every page and component imports `repo` from here and nothing else, so no
 * caller changes when the backend arrives.
 */
export const repo: Repositories = mockRepositories;

export type { Repositories } from "./types";
