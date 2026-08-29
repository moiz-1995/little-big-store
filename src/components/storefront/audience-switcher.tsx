"use client";

import { cn } from "@/lib/utils";
import { AUDIENCES } from "@/lib/domain/audience";
import { useAudience } from "@/lib/store/audience";

/**
 * The audience picker, used inside the mobile menu sheet.
 *
 * On desktop the header nav IS this control — each stage is a nav item, and
 * "All" clears back to the whole shop. There used to be a second "Shopping
 * for" strip under the header carrying the same seven choices; two navigations
 * of the same thing, one above the other, and it has been removed. The sheet
 * is where the choice lives on narrow screens, because there is no room for a
 * seven-item nav there.
 *
 * Picking a stage writes the cookie and refreshes, so every server component
 * re-renders scoped to that person: the homepage, the shop, search, the lot.
 * It is not a link to a separate page — it changes the shop you are standing
 * in. Pressing the active one again clears the filter.
 */
export function AudiencePicker({ onPick }: { onPick?: () => void }) {
  const { audience, setAudience } = useAudience();

  return (
    <div>
      <p className="t-index mb-3 text-muted-foreground">Shopping for</p>
      <ul className="space-y-1">
        {AUDIENCES.map((a) => {
          const active = audience === a.id;
          return (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => {
                  setAudience(active ? null : a.id);
                  onPick?.();
                }}
                aria-pressed={active}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-md px-3 py-3 text-left transition-colors",
                  active ? "bg-ink text-[#f2efe9]" : "hover:bg-paper-sunk"
                )}
              >
                <span>
                  <span className="block text-[0.9375rem] font-medium">{a.label}</span>
                  <span
                    className={cn(
                      "mt-0.5 block text-[0.75rem]",
                      active ? "text-[#f2efe9]/60" : "text-muted-foreground"
                    )}
                  >
                    {a.band}
                  </span>
                </span>
                {active && (
                  <span className="t-index shrink-0 text-[#f2efe9]/70">Tap to clear</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
