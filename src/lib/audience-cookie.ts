import { cookies } from "next/headers";
import {
  AUDIENCE_BY_ID,
  AUDIENCE_COOKIE,
  isAudienceId,
  type Audience,
  type AudienceId,
} from "./domain/audience";

/**
 * The chosen audience lives in a cookie, not localStorage.
 *
 * That is the whole reason the filter can reach the homepage: a cookie is sent
 * with the document request, so the server renders the toddler homepage rather
 * than shipping everything and hiding most of it in the browser. localStorage
 * could never do that — the server cannot see it.
 *
 * Written client-side by `useAudience()` so switching is instant, and read here
 * by every server component that needs to scope its data.
 */
export { AUDIENCE_COOKIE };

/** Reads the audience for the current request. Null means "show everything". */
export async function getAudience(): Promise<Audience | null> {
  const store = await cookies();
  const raw = store.get(AUDIENCE_COOKIE)?.value;
  if (!raw || !isAudienceId(raw)) return null;
  return AUDIENCE_BY_ID.get(raw) ?? null;
}

export async function getAudienceId(): Promise<AudienceId | null> {
  return (await getAudience())?.id ?? null;
}
