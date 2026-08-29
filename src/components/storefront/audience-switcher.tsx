"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { X, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { AUDIENCES, HOUSEHOLD, LADDER, type AudienceId } from "@/lib/domain/audience";
import { useAudience } from "@/lib/store/audience";

/**
 * THE SCALE BAR — the site-wide audience control.
 *
 * Picking a stage writes the cookie and refreshes, so every server component
 * re-renders scoped to that person: the homepage, the shop, search, the lot.
 * It is not a link to a separate page — it changes the shop you are standing in.
 */
export function AudienceSwitcher({ className }: { className?: string }) {
  const { audience, setAudience } = useAudience();
  const reduced = useReducedMotion();

  const Item = ({ id }: { id: AudienceId }) => {
    const a = AUDIENCES.find((x) => x.id === id)!;
    const active = audience === id;
    return (
      <button
        type="button"
        onClick={() => setAudience(active ? null : id)}
        aria-pressed={active}
        className={cn(
          "relative shrink-0 rounded-full px-3.5 py-2 transition-colors duration-300",
          active ? "text-[#f2efe9]" : "text-foreground/65 hover:text-foreground"
        )}
      >
        {active && (
          <motion.span
            layoutId={reduced ? undefined : "aud-pill"}
            className="absolute inset-0 rounded-full bg-ink"
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          />
        )}
        <span className="relative flex items-baseline gap-1.5 whitespace-nowrap">
          {/* Deliberately a step down from the main nav's 0.875rem. Two rows
              of identically weighted links read as two navs competing; this
              one is a status readout, so it should look like one. */}
          <span className={cn("text-[0.75rem]", active ? "font-medium" : "font-normal")}>
            {a.label}
          </span>
          <span
            className={cn(
              "text-[0.6875rem] tabular-nums transition-colors",
              active ? "text-[#f2efe9]/60" : "text-muted-foreground/70"
            )}
          >
            {a.band}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span className="t-index shrink-0 pr-1 text-muted-foreground">Shopping for</span>

      <div className="flex shrink-0 items-center gap-0.5">
        {LADDER.map((a) => (
          <Item key={a.id} id={a.id} />
        ))}
      </div>

      <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-0.5">
        {HOUSEHOLD.map((a) => (
          <Item key={a.id} id={a.id} />
        ))}
      </div>

      {audience && (
        <button
          type="button"
          onClick={() => setAudience(null)}
          className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[0.75rem] text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="size-3" aria-hidden="true" />
          Show everything
        </button>
      )}
    </div>
  );
}

/**
 * The persistent "you are shopping for X" strip.
 *
 * Always visible while an audience is chosen, because a filtered shop that does
 * not say it is filtered is just a shop that looks half-empty.
 */
export function AudienceBar() {
  const { audience, setAudience } = useAudience();
  const current = audience ? AUDIENCES.find((a) => a.id === audience) : null;

  return (
    <div
      className={cn(
        "border-b transition-colors duration-500",
        current ? "border-world/25 bg-world/8" : "border-border bg-[var(--paper-raised)]"
      )}
    >
      <div className="shell py-2">
        {/* Wide: the whole scale is visible and switchable in one click. */}
        <div className="hide-scrollbar hidden overflow-x-auto lg:block">
          <AudienceSwitcher />
        </div>

        {/* Narrow: state + a jump back, with the full picker in the menu sheet. */}
        <div className="flex items-center justify-between gap-3 lg:hidden">
          {current ? (
            <>
              <p className="t-index min-w-0 truncate text-foreground">
                <span className="text-muted-foreground">Shopping for</span>{" "}
                <span className="text-world">{current.label}</span>
                <span className="text-muted-foreground"> · {current.band}</span>
              </p>
              <button
                type="button"
                onClick={() => setAudience(null)}
                className="t-index inline-flex shrink-0 items-center gap-1 text-muted-foreground"
              >
                <X className="size-3" aria-hidden="true" />
                Clear
              </button>
            </>
          ) : (
            <div className="hide-scrollbar -mx-1 flex w-full gap-1 overflow-x-auto px-1">
              <span className="t-index shrink-0 self-center pr-1 text-muted-foreground">
                Shopping for
              </span>
              {AUDIENCES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAudience(a.id)}
                  className="shrink-0 rounded-full border border-input px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Full picker used inside the mobile menu sheet, where there is room to show
 * every option with its age band.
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
                {active && <Check className="size-4 shrink-0" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
      {audience && (
        <button
          type="button"
          onClick={() => {
            setAudience(null);
            onPick?.();
          }}
          className="mt-3 inline-flex items-center gap-1.5 px-3 text-[0.8125rem] text-muted-foreground underline underline-offset-4"
        >
          <X className="size-3.5" aria-hidden="true" />
          Show everything
        </button>
      )}
    </div>
  );
}

/** Link to the dedicated, shareable page for an audience. */
export function AudiencePageLink({ id, children }: { id: AudienceId; children: React.ReactNode }) {
  const router = useRouter();
  const { setAudience } = useAudience();
  return (
    <Link
      href={`/for/${id}`}
      onClick={(e) => {
        e.preventDefault();
        setAudience(id);
        router.push(`/for/${id}`);
      }}
    >
      {children}
    </Link>
  );
}
