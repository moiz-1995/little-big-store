"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Archive, ExternalLink, ImageOff, Loader2, Pencil, Undo2 } from "lucide-react";
import { setProductStatus } from "@/app/admin/products/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ProductStatus, World } from "@/lib/domain/types";
import { formatPKR, stockState, type StockState } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The products list, in two shapes.
 *
 * Wide screens get a table because the owner is comparing prices and margins
 * down a column. Phones get one card per product with exactly the same facts —
 * a table squeezed onto a 390px screen is a table nobody reads.
 */

export interface ProductRow {
  id: string;
  slug: string;
  name: string;
  /** The code printed on the product label. */
  sku: string;
  categoryName: string;
  world: World;
  price: number;
  /** OWNER ONLY. What the product cost to buy in. Never leaves the admin. */
  costPrice?: number;
  stock: number;
  lowStockThreshold: number;
  status: ProductStatus;
  /** The product's front photo, if one has been added. */
  thumbnailSrc?: string;
}

const STATUS_LABEL: Record<ProductStatus, string> = {
  published: "In your shop",
  draft: "Draft",
  archived: "Archived",
};

const STATUS_STYLE: Record<ProductStatus, string> = {
  published: "border-success/25 bg-success/10 text-success",
  draft: "border-border bg-paper-sunk text-foreground/70",
  archived: "border-border bg-white text-muted-foreground",
};

const WORLD_LABEL: Record<World, string> = {
  little: "Little",
  big: "Big",
};

/** Warm for the kids' half of the shop, cool for the grown-up half. */
const WORLD_STYLE: Record<World, string> = {
  little: "border-mango-deep/25 bg-mango/15 text-mango-deep",
  big: "border-sky-deep/25 bg-sky/25 text-sky-deep",
};

/** Only the two states worth interrupting the owner about get a word. */
const STOCK_NOTE: Record<StockState, string | null> = {
  in: null,
  low: "Running low",
  out: "Out of stock",
};

/**
 * How much of the shelf price is left after the product has been paid for.
 * Returns nothing when the cost price has not been entered — a guessed margin
 * is worse than no margin.
 */
function marginPercent(price: number, costPrice?: number): number | null {
  if (costPrice === undefined || price <= 0) return null;
  return Math.round(((price - costPrice) / price) * 100);
}

const TAP_TARGET =
  "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-white text-[0.875rem] font-medium text-foreground outline-none transition-colors hover:bg-paper-sunk focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:bg-white disabled:text-muted-foreground/60 disabled:hover:bg-white";

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function StatusPill({ status }: { status: ProductStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border px-2 py-1 text-[0.75rem] font-medium",
        STATUS_STYLE[status]
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

function WorldPill({ world }: { world: World }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border px-2 py-1 text-[0.75rem] font-medium",
        WORLD_STYLE[world]
      )}
    >
      {WORLD_LABEL[world]}
    </span>
  );
}

/** Decorative: the product name always sits next to it, so alt stays empty. */
function Thumbnail({ row, className }: { row: ProductRow; className?: string }) {
  if (!row.thumbnailSrc) {
    return (
      <div
        className={cn(
          "grid shrink-0 place-items-center rounded-md border border-border bg-paper",
          className
        )}
      >
        <ImageOff className="size-4 text-muted-foreground/60" aria-hidden="true" />
        <span className="sr-only">No photo added yet</span>
      </div>
    );
  }
  return (
    // Sized to what a thumbnail actually needs, not to the full shop photo —
    // the owner should not pay for 1400px of backpack to fill 64px of screen.
    <Image
      src={row.thumbnailSrc}
      alt=""
      width={112}
      height={140}
      className={cn("shrink-0 rounded-md border border-border bg-paper object-cover", className)}
    />
  );
}

function MoneyOrDash({ amount }: { amount?: number }) {
  if (amount === undefined) {
    return (
      <span className="text-muted-foreground">
        —<span className="sr-only">not added yet</span>
      </span>
    );
  }
  return <span data-numeric>{formatPKR(amount)}</span>;
}

function Margin({ row }: { row: ProductRow }) {
  const percent = marginPercent(row.price, row.costPrice);
  if (percent === null) {
    return (
      <span className="text-muted-foreground">
        —<span className="sr-only">add a cost price to see the margin</span>
      </span>
    );
  }
  // A price at or below what the product cost is the one number the owner
  // must never scroll past, so it is called out rather than left as a figure.
  const losing = percent <= 0;
  return (
    <span className={cn(losing && "font-semibold text-destructive")}>
      <span data-numeric>{percent}%</span>
      {losing && <span className="block text-[0.6875rem] font-normal">Losing money</span>}
    </span>
  );
}

function Stock({ row }: { row: ProductRow }) {
  const state = stockState(row.stock, row.lowStockThreshold);
  const note = STOCK_NOTE[state];
  return (
    <span
      className={cn(
        state === "out" && "font-semibold text-destructive",
        state === "low" && "font-semibold text-warning"
      )}
    >
      <span data-numeric>{row.stock}</span>
      {note && <span className="block text-[0.6875rem] font-normal">{note}</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Row actions                                                         */
/* ------------------------------------------------------------------ */

function RowActions({ row }: { row: ProductRow }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function move(status: ProductStatus) {
    setError(null);
    startTransition(async () => {
      const result = await setProductStatus(row.id, status);
      if (result.ok) {
        setConfirmOpen(false);
      } else {
        setError(result.message);
      }
    });
  }

  const isArchived = row.status === "archived";
  const isInShop = row.status === "published";

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <Link
          href={`/admin/products/${row.id}`}
          className={cn(TAP_TARGET, "flex-1 px-4 md:flex-none")}
        >
          <Pencil className="size-4" aria-hidden="true" />
          Edit
          <span className="sr-only"> {row.name}</span>
        </Link>

        {isInShop ? (
          <Link
            href={`/products/${row.slug}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`See ${row.name} the way customers see it (opens a new tab)`}
            title="See it in your shop"
            className={cn(TAP_TARGET, "w-11")}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          // Draft and archived products have no page a customer can open, so
          // the button stays in place and explains itself instead of vanishing.
          <button
            type="button"
            disabled
            aria-label={`${row.name} is not in your shop yet, so there is nothing for customers to open`}
            title="Not in your shop yet"
            className={cn(TAP_TARGET, "w-11")}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
          </button>
        )}

        {isArchived ? (
          <button
            type="button"
            onClick={() => move("draft")}
            disabled={pending}
            aria-label={`Bring ${row.name} back as a draft`}
            title="Bring it back as a draft"
            className={cn(TAP_TARGET, "w-11")}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Undo2 className="size-4" aria-hidden="true" />
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            aria-label={`Archive ${row.name}`}
            title="Archive it"
            className={cn(TAP_TARGET, "w-11")}
          >
            <Archive className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2 max-w-[22rem] text-[0.75rem] text-destructive">
          {error}
        </p>
      )}

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) setError(null);
        }}
      >
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[1.0625rem] normal-case tracking-normal">
              Archive {row.name}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[0.9375rem]">
              Archiving takes it out of your shop so customers can no longer find it or
              order it. Nothing is thrown away — the photos, the price, the cost price and
              every past order stay exactly as they are, and you can bring it back with one
              tap whenever you like.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <p className="text-[0.8125rem] text-muted-foreground sm:text-left">
            There is no delete button on purpose. Older orders name the products they
            contain, so removing one for good would leave those orders pointing at nothing.
          </p>

          {error && (
            <p role="alert" className="text-[0.8125rem] text-destructive sm:text-left">
              {error}
            </p>
          )}

          {/* The safer choice is listed first: on a phone it sits above the
              archive button, on a desktop it sits to its left. */}
          <AlertDialogFooter className="flex-col sm:flex-row sm:justify-end">
            <AlertDialogCancel
              className="h-11 text-[0.875rem] font-medium tracking-normal normal-case"
              disabled={pending}
            >
              Keep it in the shop
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-11 text-[0.875rem] font-medium tracking-normal normal-case"
              disabled={pending}
              onClick={(event) => {
                // Keep the dialog on screen until the change has actually gone
                // through, so a failure is never mistaken for a success.
                event.preventDefault();
                move("archived");
              }}
            >
              {pending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Archiving…
                </>
              ) : (
                "Archive it"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The list                                                            */
/* ------------------------------------------------------------------ */

export function ProductsTable({ rows }: { rows: ProductRow[] }) {
  return (
    <>
      {/* ---------------- phones and small tablets ---------------- */}
      <ul className="space-y-3 lg:hidden">
        {rows.map((row) => (
          <li key={row.id} className="rounded-md border border-border bg-white p-4">
            <div className="flex gap-3">
              <Thumbnail row={row} className="size-16" />
              <div className="min-w-0 flex-1">
                <h3 className="text-[0.9375rem] leading-snug font-semibold">{row.name}</h3>
                <p className="mt-1 text-[0.8125rem] text-muted-foreground">
                  {row.categoryName}
                </p>
                <p className="mt-1 font-mono text-[0.75rem] text-muted-foreground">
                  {row.sku}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <StatusPill status={row.status} />
                  <WorldPill world={row.world} />
                </div>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-4 text-[0.875rem]">
              <div>
                <dt className="text-[0.75rem] text-muted-foreground">Selling price</dt>
                <dd className="mt-0.5 font-medium">
                  <span data-numeric>{formatPKR(row.price)}</span>
                </dd>
              </div>
              <div>
                <dt className="text-[0.75rem] text-muted-foreground">Cost price</dt>
                <dd className="mt-0.5">
                  <MoneyOrDash amount={row.costPrice} />
                </dd>
              </div>
              <div>
                <dt className="text-[0.75rem] text-muted-foreground">You keep</dt>
                <dd className="mt-0.5">
                  <Margin row={row} />
                </dd>
              </div>
              <div>
                <dt className="text-[0.75rem] text-muted-foreground">In stock</dt>
                <dd className="mt-0.5">
                  <Stock row={row} />
                </dd>
              </div>
            </dl>

            <div className="mt-4">
              <RowActions row={row} />
            </div>
          </li>
        ))}
      </ul>

      {/* ---------------- desktop ---------------- */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[56rem] border-collapse text-[0.875rem]">
          <caption className="sr-only">
            Your products, with selling price, cost price, what you keep on each sale, and
            how many are in stock.
          </caption>
          <thead>
            <tr className="border-b border-border text-left">
              <th scope="col" className="px-3 py-2.5">
                <span className="sr-only">Photo</span>
              </th>
              <th scope="col" className="px-3 py-2.5 text-[0.75rem] font-medium text-muted-foreground">
                Product
              </th>
              <th scope="col" className="px-3 py-2.5 text-[0.75rem] font-medium text-muted-foreground">
                Half of shop
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-[0.75rem] font-medium text-muted-foreground">
                Selling price
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-[0.75rem] font-medium text-muted-foreground">
                Cost price
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-[0.75rem] font-medium text-muted-foreground">
                You keep
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-[0.75rem] font-medium text-muted-foreground">
                In stock
              </th>
              <th scope="col" className="px-3 py-2.5 text-[0.75rem] font-medium text-muted-foreground">
                Status
              </th>
              <th scope="col" className="px-3 py-2.5">
                <span className="sr-only">Things you can do</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-0 align-top">
                <td className="px-3 py-3">
                  <Thumbnail row={row} className="h-14 w-11" />
                </td>
                <th scope="row" className="max-w-[20rem] px-3 py-3 text-left font-normal">
                  <span className="block font-semibold">{row.name}</span>
                  <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
                    {row.categoryName}
                  </span>
                  <span className="mt-0.5 block font-mono text-[0.75rem] text-muted-foreground">
                    {row.sku}
                  </span>
                </th>
                <td className="px-3 py-3">
                  <WorldPill world={row.world} />
                </td>
                <td className="px-3 py-3 text-right font-medium whitespace-nowrap">
                  <span data-numeric>{formatPKR(row.price)}</span>
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap">
                  <MoneyOrDash amount={row.costPrice} />
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap">
                  <Margin row={row} />
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap">
                  <Stock row={row} />
                </td>
                <td className="px-3 py-3">
                  <StatusPill status={row.status} />
                </td>
                <td className="px-3 py-3">
                  <RowActions row={row} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
