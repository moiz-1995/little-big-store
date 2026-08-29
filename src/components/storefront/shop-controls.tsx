"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SlidersHorizontal, X, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import type { Category, SortKey } from "@/lib/domain/types";
import { formatPKR } from "@/lib/format";

const EASE = [0.16, 1, 0.3, 1] as const;

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name-asc", label: "A–Z" },
];

const PRICE_BANDS = [
  { id: "0-2500", label: `Under ${formatPKR(2500)}` },
  { id: "2500-5000", label: `${formatPKR(2500)} – ${formatPKR(5000)}` },
  { id: "5000-10000", label: `${formatPKR(5000)} – ${formatPKR(10000)}` },
  { id: "10000-", label: `Over ${formatPKR(10000)}` },
];

/**
 * Filters live in the URL.
 *
 * Every filtered view is therefore shareable, back-button-correct and
 * server-rendered — the grid is never assembled in the browser. These
 * components only read and write search params, so the toolbar and the rail
 * need no shared state between them.
 */
function useFilterState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const update = useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString());
      mutate(next);
      const qs = next.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router]
  );

  const world = params.get("world");
  const activeCats = params.getAll("category");
  const band = params.get("price");
  const inStock = params.get("stock") === "in";
  const sort = (params.get("sort") ?? "featured") as SortKey;

  return {
    update,
    world,
    activeCats,
    band,
    inStock,
    sort,
    activeCount:
      (world ? 1 : 0) + activeCats.length + (band ? 1 : 0) + (inStock ? 1 : 0),
  };
}

/* ------------------------------------------------------------------ */
/* Filter body — shared by the desktop rail and the mobile sheet       */
/* ------------------------------------------------------------------ */

function FilterBody({
  categories,
  showWorld,
}: {
  categories: Category[];
  showWorld: boolean;
}) {
  const { update, world, activeCats, band, inStock, activeCount } = useFilterState();

  const toggleCategory = (slug: string) =>
    update((p) => {
      const current = p.getAll("category");
      p.delete("category");
      const next = current.includes(slug)
        ? current.filter((c) => c !== slug)
        : [...current, slug];
      next.forEach((c) => p.append("category", c));
    });

  return (
    <div className="space-y-8">
      {showWorld && (
        <FilterGroup label="World">
          {(["little", "big"] as const).map((w) => (
            <Choice
              key={w}
              checked={world === w}
              onChange={() =>
                update((p) => (world === w ? p.delete("world") : p.set("world", w)))
              }
              label={w === "little" ? "Little — school" : "Big — work & travel"}
            />
          ))}
        </FilterGroup>
      )}

      <FilterGroup label="Category">
        <div className="max-h-[16rem] overflow-y-auto pr-1">
          {categories.map((c) => (
            <Choice
              key={c.id}
              checked={activeCats.includes(c.slug)}
              onChange={() => toggleCategory(c.slug)}
              label={c.name}
            />
          ))}
        </div>
      </FilterGroup>

      <FilterGroup label="Price">
        {PRICE_BANDS.map((b) => (
          <Choice
            key={b.id}
            checked={band === b.id}
            onChange={() =>
              update((p) => (band === b.id ? p.delete("price") : p.set("price", b.id)))
            }
            label={b.label}
          />
        ))}
      </FilterGroup>

      <FilterGroup label="Availability">
        <Choice
          checked={inStock}
          onChange={() => update((p) => (inStock ? p.delete("stock") : p.set("stock", "in")))}
          label="In stock only"
        />
      </FilterGroup>

      {activeCount > 0 && (
        <button
          type="button"
          onClick={() =>
            update((p) => {
              p.delete("world");
              p.delete("category");
              p.delete("price");
              p.delete("stock");
            })
          }
          className="t-index text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Clear all filters
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toolbar (count + sort + mobile filter sheet)                        */
/* ------------------------------------------------------------------ */

export function ShopToolbar({
  categories,
  resultCount,
  showWorld = true,
}: {
  categories: Category[];
  resultCount: number;
  showWorld?: boolean;
}) {
  const { update, sort, activeCount } = useFilterState();
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = sheetOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sheetOpen]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheetOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <p className="t-index text-muted-foreground">
          <span className="text-foreground" data-numeric>
            {resultCount}
          </span>{" "}
          {resultCount === 1 ? "piece" : "pieces"}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-input px-4 text-[0.75rem] font-semibold tracking-[0.1em] uppercase lg:hidden"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Filter
            {activeCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-ink text-[0.625rem] text-[#f2efe9]">
                {activeCount}
              </span>
            )}
          </button>

          <label className="flex items-center gap-2">
            <span className="t-index text-muted-foreground">Sort</span>
            <select
              value={sort}
              onChange={(e) => update((p) => p.set("sort", e.target.value))}
              className="h-10 rounded-md border border-input bg-white px-3 text-[0.8125rem] outline-none focus-visible:border-ring"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <AnimatePresence>
        {sheetOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-[70] bg-ink/45 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSheetOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Filters"
              className="fixed inset-x-0 bottom-0 z-[71] flex max-h-[86svh] flex-col rounded-t-xl bg-[#f6f4f0] lg:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.4, ease: EASE }}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4">
                <h2 className="t-h3 text-[1.0625rem]">Filter</h2>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close filters"
                  className="-mr-2 grid size-10 place-items-center rounded-md"
                >
                  <X className="size-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
                <FilterBody categories={categories} showWorld={showWorld} />
              </div>
              <div className="shrink-0 border-t border-border px-5 py-4">
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="btn-tactile h-12 w-full rounded-md bg-ink text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
                >
                  Show {resultCount} {resultCount === 1 ? "piece" : "pieces"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Desktop rail                                                        */
/* ------------------------------------------------------------------ */

export function ShopFilterRail({
  categories,
  showWorld = true,
}: {
  categories: Category[];
  showWorld?: boolean;
}) {
  return (
    <aside aria-label="Filters" className="sticky top-[100px]">
      <FilterBody categories={categories} showWorld={showWorld} />
    </aside>
  );
}

/* ------------------------------------------------------------------ */

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="t-index mb-3 text-muted-foreground">{label}</legend>
      <div className="space-y-0.5">{children}</div>
    </fieldset>
  );
}

function Choice({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1.5 text-[0.875rem]">
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only" />
      <span
        aria-hidden="true"
        className={cn(
          "grid size-[1.125rem] shrink-0 place-items-center rounded-sm border transition-colors",
          checked ? "border-ink bg-ink text-[#f2efe9]" : "border-input bg-white"
        )}
      >
        {checked && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className={cn(checked && "font-medium")}>{label}</span>
    </label>
  );
}
