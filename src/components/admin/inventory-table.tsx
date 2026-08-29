"use client";

import Image from "next/image";
import { useMemo, useState, useTransition } from "react";
import {
  Check,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/admin/shell";
import { initials, stockLabel, stockState, type StockState } from "@/lib/format";
import {
  updateStockLevels,
  type SaveStockResult,
} from "@/app/admin/inventory/actions";

/**
 * The Stock screen's table — one row per colour, not per product, because the
 * owner counts colours off a shelf, not products off a list.
 *
 * Every edit is staged here and nothing reaches the shop until "Save stock
 * changes" is pressed. On a phone a stepper is a very easy thing to knock, and
 * a knocked stepper that wrote straight through would silently change what
 * customers can buy.
 */

export interface StockRow {
  /** `${productId}:${variantId}` — stable identity for the staged edits. */
  key: string;
  productId: string;
  variantId: string;
  productName: string;
  categoryName: string;
  colorName: string;
  colorHex: string;
  size?: string;
  sku: string;
  /** The number currently saved. The staged edit lives in local state. */
  stock: number;
  lowStockThreshold: number;
  imageSrc?: string;
}

type Filter = "all" | "low" | "out";

const MAX_STOCK = 9999;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "low", label: "Running low" },
  { id: "out", label: "Out of stock" },
];

const PILL_TONE: Record<StockState, string> = {
  in: "border-border bg-paper-sunk/60 text-foreground",
  low: "border-warning/35 bg-warning/10 text-warning",
  out: "border-destructive/35 bg-destructive/10 text-destructive",
};

const clamp = (n: number) => Math.min(MAX_STOCK, Math.max(0, n));

export function InventoryTable({ rows }: { rows: StockRow[] }) {
  /** Staged edits, keyed by row. Kept as typed text so a box can be emptied. */
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [term, setTerm] = useState("");
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [result, setResult] = useState<SaveStockResult | null>(null);
  const [saving, startSaving] = useTransition();

  const rawFor = (row: StockRow) => draft[row.key] ?? String(row.stock);

  /** What the row would be if saved right now. An empty box reads as unchanged. */
  const valueFor = (row: StockRow) => {
    const n = Number.parseInt(rawFor(row), 10);
    return Number.isInteger(n) ? clamp(n) : row.stock;
  };

  const changed = useMemo(
    () =>
      rows.filter((row) => {
        const raw = draft[row.key];
        if (raw === undefined) return false;
        const n = Number.parseInt(raw, 10);
        return Number.isInteger(n) && clamp(n) !== row.stock;
      }),
    [rows, draft]
  );

  /**
   * Tabs and counts read the SAVED number, never the staged one. If they read
   * the staged number, a row would jump out from under the owner's finger the
   * moment they fixed it.
   */
  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const row of rows) {
      const state = stockState(row.stock, row.lowStockThreshold);
      if (state === "low") low += 1;
      if (state === "out") out += 1;
    }
    return { all: rows.length, low, out };
  }, [rows]);

  const visible = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return rows.filter((row) => {
      const state = stockState(row.stock, row.lowStockThreshold);
      if (filter === "low" && state !== "low") return false;
      if (filter === "out" && state !== "out") return false;
      if (!needle) return true;
      return [row.productName, row.colorName, row.sku, row.categoryName, row.size]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, filter, term]);

  function setValue(row: StockRow, next: number) {
    setDraft((prev) => ({ ...prev, [row.key]: String(clamp(next)) }));
    setResult(null);
  }

  function onType(row: StockRow, text: string) {
    // Digits only, and never longer than the largest count we accept.
    const cleaned = text.replace(/[^0-9]/g, "").slice(0, 4);
    setDraft((prev) => ({ ...prev, [row.key]: cleaned }));
    setResult(null);
  }

  /** An emptied box goes back to the saved number rather than becoming zero. */
  function onLeaveBox(row: StockRow) {
    setDraft((prev) => {
      const raw = prev[row.key];
      if (raw === undefined) return prev;
      const n = Number.parseInt(raw, 10);
      if (!Number.isInteger(n)) {
        const next = { ...prev };
        delete next[row.key];
        return next;
      }
      return { ...prev, [row.key]: String(clamp(n)) };
    });
  }

  function discardChanges() {
    setDraft({});
    setConfirmingReset(false);
    setResult(null);
  }

  function save() {
    const payload = changed.map((row) => ({
      productId: row.productId,
      variantId: row.variantId,
      stock: valueFor(row),
    }));
    startSaving(async () => {
      const outcome = await updateStockLevels(payload);
      setResult(outcome);
      // Only clear the staged edits once the shop has actually taken them,
      // otherwise a failed save would look like it worked.
      if (outcome.ok) setDraft({});
    });
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        title="Nothing to count yet"
        body="Once you add a product with at least one colour, its stock will appear here for you to keep up to date."
      />
    );
  }

  return (
    <div>
      {/* ---------------- filters and search ---------------- */}
      <div className="rounded-lg border border-border bg-white p-4 md:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Show which stock"
            className="flex flex-wrap gap-2"
          >
            {FILTERS.map((tab) => {
              const active = filter === tab.id;
              const count =
                tab.id === "all" ? counts.all : tab.id === "low" ? counts.low : counts.out;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex h-11 items-center gap-2 rounded-md border px-4 text-[0.875rem] font-medium transition-colors",
                    active
                      ? "border-ink bg-ink text-[#f2efe9]"
                      : "border-border bg-white text-foreground/80 hover:bg-paper-sunk"
                  )}
                >
                  {tab.label}
                  <span
                    data-numeric
                    className={cn(
                      "text-[0.8125rem]",
                      active ? "text-[#f2efe9]/70" : "text-muted-foreground"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:w-[22rem]">
            <label htmlFor="stock-search" className="sr-only">
              Search your stock
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="stock-search"
                type="search"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search by product, colour or code"
                className="h-11 w-full rounded-md border border-input bg-white pr-3 pl-9 text-[0.9375rem] outline-none focus-visible:border-ring"
              />
            </div>
          </div>
        </div>

        <p className="mt-3 text-[0.8125rem] text-muted-foreground">
          Rows stay where they are while you type. They only move between these
          three groups after you save.
        </p>
      </div>

      {/* ---------------- what happened last time you saved ---------------- */}
      {result && (
        <div
          role="status"
          className={cn(
            "mt-4 flex items-start gap-3 rounded-lg border p-4",
            result.ok
              ? "border-success/30 bg-success/10"
              : "border-destructive/30 bg-destructive/10"
          )}
        >
          {result.ok ? (
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0 text-destructive"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-[0.875rem] font-medium",
                result.ok ? "text-success" : "text-destructive"
              )}
            >
              {result.message}
            </p>
            {result.ok && result.saved > 0 && (
              <p className="mt-1 text-[0.8125rem] text-muted-foreground">
                Your shop is showing the new numbers now. This is still the
                practice version, so it forgets everything when the site
                restarts.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setResult(null)}
            aria-label="Hide this message"
            className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-white/60"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ---------------- the list ---------------- */}
      {visible.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={Search}
            title={
              filter === "low"
                ? "Nothing is running low"
                : filter === "out"
                  ? "Nothing is out of stock"
                  : "Nothing matches that search"
            }
            body={
              filter === "all"
                ? "Try a shorter word, or part of the product code."
                : "Good news — every colour in this group has enough on the shelf. Try another group to see the rest of your stock."
            }
            action={
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setTerm("");
                }}
                className="btn-tactile flex h-11 items-center rounded-md border border-border bg-white px-5 text-[0.875rem] font-medium hover:bg-paper-sunk"
              >
                Show all stock
              </button>
            }
          />
        </div>
      ) : (
        <>
          {/* ----- phone: one card per colour ----- */}
          <ul className="mt-4 space-y-3 md:hidden">
            {visible.map((row) => {
              const value = valueFor(row);
              const isChanged = value !== row.stock && draft[row.key] !== undefined;
              return (
                <li
                  key={row.key}
                  className={cn(
                    "rounded-lg border bg-white p-4",
                    isChanged ? "border-ink" : "border-border"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <Thumb row={row} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.9375rem] leading-snug font-medium">
                        {row.productName}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
                        <Swatch hex={row.colorHex} />
                        {row.colorName}
                        {row.size ? ` · ${row.size}` : ""}
                      </p>
                      <p
                        data-numeric
                        className="mt-1 font-mono text-[0.75rem] tracking-[0.04em] text-muted-foreground uppercase"
                      >
                        {row.sku}
                      </p>
                    </div>
                    <StatusPill value={value} threshold={row.lowStockThreshold} />
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <Stepper
                      row={row}
                      idPrefix="card"
                      raw={rawFor(row)}
                      onStep={(delta) => setValue(row, valueFor(row) + delta)}
                      onType={(text) => onType(row, text)}
                      onLeave={() => onLeaveBox(row)}
                      disabled={saving}
                    />
                    {isChanged && <WasNote from={row.stock} />}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* ----- tablet and up: a real table ----- */}
          <div className="mt-4 hidden overflow-x-auto rounded-lg border border-border bg-white md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">
                Your stock, one row for each colour of each product. Change a
                number, then save all your changes together.
              </caption>
              <thead>
                <tr className="border-b border-border">
                  <Th className="w-[40%]">Product</Th>
                  <Th>Colour</Th>
                  <Th>Product code</Th>
                  <Th className="w-[13rem]">On the shelf</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const value = valueFor(row);
                  const isChanged =
                    value !== row.stock && draft[row.key] !== undefined;
                  return (
                    <tr
                      key={row.key}
                      className={cn(
                        "border-b border-border last:border-b-0",
                        isChanged && "bg-paper/60"
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb row={row} />
                          <div className="min-w-0">
                            <p className="text-[0.9375rem] leading-snug font-medium">
                              {row.productName}
                            </p>
                            <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                              {row.categoryName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2 text-[0.875rem]">
                          <Swatch hex={row.colorHex} />
                          {row.colorName}
                          {row.size && (
                            <span className="text-muted-foreground">{row.size}</span>
                          )}
                        </span>
                      </td>
                      <td
                        data-numeric
                        className="px-4 py-3 font-mono text-[0.8125rem] tracking-[0.04em] text-muted-foreground uppercase"
                      >
                        {row.sku}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Stepper
                            row={row}
                            idPrefix="table"
                            raw={rawFor(row)}
                            onStep={(delta) => setValue(row, valueFor(row) + delta)}
                            onType={(text) => onType(row, text)}
                            onLeave={() => onLeaveBox(row)}
                            disabled={saving}
                          />
                          {isChanged && <WasNote from={row.stock} />}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill value={value} threshold={row.lowStockThreshold} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ---------------- the one action on this screen ---------------- */}
      <div className="sticky bottom-0 z-20 mt-4 rounded-lg border border-border bg-white p-3 shadow-[0_-8px_24px_-16px_rgba(18,22,28,0.45)]">
        {confirmingReset ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[0.875rem]">
              Throw away your{" "}
              <span data-numeric className="font-semibold">
                {changed.length}
              </span>{" "}
              unsaved {changed.length === 1 ? "change" : "changes"}?
            </p>
            <div className="flex flex-wrap gap-2">
              {/* Safer choice first, and it is the one that looks like a button. */}
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="btn-tactile flex h-11 items-center rounded-md bg-ink px-5 text-[0.875rem] font-medium text-[#f2efe9]"
              >
                Keep my changes
              </button>
              <button
                type="button"
                onClick={discardChanges}
                className="flex h-11 items-center rounded-md border border-destructive/40 px-5 text-[0.875rem] font-medium text-destructive hover:bg-destructive/10"
              >
                Throw them away
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p aria-live="polite" className="text-[0.875rem] text-muted-foreground">
              {changed.length === 0 ? (
                "No changes yet. Change any number above, then save."
              ) : (
                <>
                  <span data-numeric className="font-semibold text-foreground">
                    {changed.length}
                  </span>{" "}
                  {changed.length === 1 ? "number" : "numbers"} changed and not
                  saved yet.
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                disabled={changed.length === 0 || saving}
                className="flex h-11 items-center gap-2 rounded-md border border-border bg-white px-4 text-[0.875rem] font-medium hover:bg-paper-sunk disabled:opacity-45"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                onClick={save}
                disabled={changed.length === 0 || saving}
                className="btn-tactile flex h-11 min-w-[15rem] items-center justify-center gap-2 rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase disabled:opacity-45"
              >
                {saving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Saving…
                  </>
                ) : (
                  <>
                    Save stock changes
                    {changed.length > 0 && (
                      <span data-numeric>({changed.length})</span>
                    )}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Row parts                                                           */
/* ------------------------------------------------------------------ */

/**
 * The stepper. Both buttons and the box are 44px tall so they can be hit with
 * a thumb, and the box is a real number field so a shelf count of 37 can be
 * typed straight in instead of tapped thirty-seven times.
 */
function Stepper({
  row,
  idPrefix,
  raw,
  onStep,
  onType,
  onLeave,
  disabled,
}: {
  row: StockRow;
  idPrefix: string;
  raw: string;
  onStep: (delta: number) => void;
  onType: (text: string) => void;
  onLeave: () => void;
  disabled: boolean;
}) {
  const id = `stock-${idPrefix}-${row.key}`;
  const who = `${row.productName}, ${row.colorName}`;
  const atFloor = raw === "0";

  return (
    <div className="flex items-center">
      <label htmlFor={id} className="sr-only">
        Number of {who} on the shelf
      </label>
      <button
        type="button"
        onClick={() => onStep(-1)}
        disabled={disabled || atFloor}
        aria-label={`One less ${who}`}
        className="grid size-11 shrink-0 place-items-center rounded-l-md border border-input bg-white hover:bg-paper-sunk disabled:opacity-40"
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_STOCK}
        step={1}
        value={raw}
        disabled={disabled}
        onChange={(e) => onType(e.target.value)}
        onBlur={onLeave}
        onFocus={(e) => e.currentTarget.select()}
        data-numeric
        className="h-11 w-[4.25rem] border-y border-input bg-white text-center text-[1rem] font-medium outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60 [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => onStep(1)}
        disabled={disabled}
        aria-label={`One more ${who}`}
        className="grid size-11 shrink-0 place-items-center rounded-r-md border border-input bg-white hover:bg-paper-sunk disabled:opacity-40"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Shows what the number was, so a wrong tap is visible before it is saved. */
function WasNote({ from }: { from: number }) {
  return (
    <span className="text-[0.75rem] whitespace-nowrap text-muted-foreground">
      was{" "}
      <span data-numeric className="font-medium">
        {from}
      </span>
    </span>
  );
}

function StatusPill({ value, threshold }: { value: number; threshold: number }) {
  const state = stockState(value, threshold);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border px-2.5 py-1 text-[0.75rem] font-medium whitespace-nowrap",
        PILL_TONE[state]
      )}
    >
      {stockLabel(value, threshold)}
    </span>
  );
}

function Swatch({ hex }: { hex: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: hex }}
      className="inline-block size-3 shrink-0 rounded-full border border-border"
    />
  );
}

/** Decorative — the product name sits right beside it. */
function Thumb({ row }: { row: StockRow }) {
  return (
    <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-paper-sunk">
      {row.imageSrc ? (
        <Image
          src={row.imageSrc}
          alt=""
          fill
          sizes="44px"
          loading="lazy"
          className="object-cover"
        />
      ) : (
        <span className="text-[0.6875rem] font-semibold text-muted-foreground">
          {initials(row.productName)}
        </span>
      )}
    </span>
  );
}

function Th({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-3 text-[0.75rem] font-semibold tracking-[0.1em] text-muted-foreground uppercase",
        className
      )}
    >
      {children}
    </th>
  );
}
