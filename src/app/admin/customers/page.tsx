import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowUp, ShoppingCart, Users } from "lucide-react";
import { AdminCard, AdminPage, EmptyState } from "@/components/admin/shell";
import { adminRepo as repo } from "@/lib/repositories";
import { formatPKR, initials, relativeDays } from "@/lib/format";
import type { Customer } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Customers" };

/**
 * Customers.
 *
 * Read-only on purpose. Nobody is typed into this list by hand — a person
 * lands here because they placed an order, and their details are the ones they
 * wrote on that order. Letting the owner edit a name here would quietly put it
 * out of step with the delivery address the rider actually uses, so the screen
 * points back to the order instead.
 */

type SortId = "recent" | "spent" | "orders" | "name";

const SORTS: Record<
  SortId,
  {
    label: string;
    direction: "ascending" | "descending";
    compare: (a: Customer, b: Customer) => number;
  }
> = {
  recent: {
    label: "Last order",
    direction: "descending",
    compare: (a, b) => b.lastOrderAt.localeCompare(a.lastOrderAt),
  },
  spent: {
    label: "Total spent",
    direction: "descending",
    compare: (a, b) => b.totalSpent - a.totalSpent,
  },
  orders: {
    label: "Orders",
    direction: "descending",
    compare: (a, b) => b.orderCount - a.orderCount,
  },
  name: {
    label: "Name",
    direction: "ascending",
    compare: (a, b) => a.fullName.localeCompare(b.fullName),
  },
};

const SORT_IDS = Object.keys(SORTS) as SortId[];

/** tel: refuses spaces, but the owner should still read the number spaced out. */
const dialable = (phone: string) => phone.replace(/[^\d+]/g, "");

export default async function CustomersPage(props: PageProps<"/admin/customers">) {
  const params = await props.searchParams;
  const asked = Array.isArray(params.sort) ? params.sort[0] : params.sort;
  const sort: SortId = asked && asked in SORTS ? (asked as SortId) : "recent";

  const customers = [...(await repo.customers.list())].sort(SORTS[sort].compare);

  const repeat = customers.filter((c) => c.orderCount > 1).length;
  const spentAltogether = customers.reduce((sum, c) => sum + c.totalSpent, 0);

  return (
    <AdminPage
      title="Customers"
      description="Everyone who has placed an order. You never add anyone here yourself — a person appears in this list the moment their first order comes in."
    >
      {customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers yet"
          body="As soon as somebody places an order, their name, phone number and city will show up here on their own."
          action={
            <Link
              href="/admin/orders"
              className="btn-tactile flex h-11 items-center rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
            >
              Go to orders
            </Link>
          }
        />
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <Stat label="People who have ordered" value={String(customers.length)} />
            <Stat
              label="Have ordered more than once"
              value={String(repeat)}
              hint={`out of ${customers.length}`}
            />
            <Stat label="Spent with you altogether" value={formatPKR(spentAltogether)} />
          </div>

          <AdminCard
            title={`${customers.length} ${customers.length === 1 ? "person" : "people"}`}
            description="Tap a phone number to call. Tap an email address to write."
          >
            {/* Phones get the sort control as buttons; the table below carries it
                in its own column headings, where there is room for it. */}
            <div className="md:hidden">
              <p className="text-[0.75rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Sort by
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SORT_IDS.map((id) => (
                  <Link
                    key={id}
                    href={id === "recent" ? "/admin/customers" : `/admin/customers?sort=${id}`}
                    aria-current={sort === id ? "true" : undefined}
                    className={cn(
                      "flex h-11 items-center rounded-md border px-4 text-[0.875rem]",
                      sort === id
                        ? "border-ink bg-ink text-[#f2efe9]"
                        : "border-border bg-white text-foreground/80"
                    )}
                  >
                    {SORTS[id].label}
                  </Link>
                ))}
              </div>
            </div>

            {/* ---------------- desktop table ---------------- */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[52rem] border-collapse text-left">
                <caption className="sr-only">
                  Your customers, sorted by {SORTS[sort].label.toLowerCase()}. Each row shows
                  the person’s name, phone number, email address, city, how many orders they
                  have placed, how much they have spent and when they last ordered.
                </caption>
                <thead>
                  <tr className="border-b border-border">
                    <SortableHeading id="name" current={sort} label="Customer" />
                    <Heading label="Phone" />
                    <Heading label="Email" />
                    <Heading label="City" />
                    <SortableHeading id="orders" current={sort} label="Orders" align="right" />
                    <SortableHeading id="spent" current={sort} label="Total spent" align="right" />
                    <SortableHeading id="recent" current={sort} label="Last order" align="right" />
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id} className="border-b border-border last:border-b-0">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <Monogram name={c.fullName} />
                          <span className="text-[0.9375rem] font-medium">{c.fullName}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <a
                          href={`tel:${dialable(c.phone)}`}
                          data-numeric
                          className="text-[0.875rem] underline-offset-4 hover:underline"
                        >
                          {c.phone}
                        </a>
                      </td>
                      <td className="py-3 pr-4">
                        {c.email ? (
                          <a
                            href={`mailto:${c.email}`}
                            className="text-[0.875rem] underline-offset-4 hover:underline"
                          >
                            {c.email}
                          </a>
                        ) : (
                          <span className="text-[0.875rem] text-muted-foreground">
                            Not given
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-[0.875rem]">{c.city}</td>
                      <td data-numeric className="py-3 pr-4 text-right text-[0.875rem]">
                        {c.orderCount}
                      </td>
                      <td
                        data-numeric
                        className="py-3 pr-4 text-right text-[0.875rem] font-medium"
                      >
                        {formatPKR(c.totalSpent)}
                      </td>
                      <td className="py-3 text-right text-[0.875rem] text-muted-foreground">
                        {relativeDays(c.lastOrderAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ---------------- phone: one card per person ---------------- */}
            <ul className="mt-5 space-y-3 md:hidden">
              {customers.map((c) => (
                <li key={c.id} className="rounded-md border border-border p-4">
                  <div className="flex items-center gap-3">
                    <Monogram name={c.fullName} />
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-medium">{c.fullName}</p>
                      <p className="text-[0.8125rem] text-muted-foreground">{c.city}</p>
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-y-3 text-[0.875rem]">
                    <div>
                      <dt className="text-[0.75rem] text-muted-foreground">Orders</dt>
                      <dd data-numeric className="mt-0.5">
                        {c.orderCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[0.75rem] text-muted-foreground">Total spent</dt>
                      <dd data-numeric className="mt-0.5 font-medium">
                        {formatPKR(c.totalSpent)}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[0.75rem] text-muted-foreground">Last order</dt>
                      <dd className="mt-0.5">{relativeDays(c.lastOrderAt)}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <a
                      href={`tel:${dialable(c.phone)}`}
                      data-numeric
                      className="flex h-11 flex-1 items-center justify-center rounded-md border border-border px-4 text-[0.875rem]"
                    >
                      {c.phone}
                    </a>
                    {c.email && (
                      <a
                        href={`mailto:${c.email}`}
                        aria-label={`Write to ${c.fullName}`}
                        className="flex h-11 w-full items-center justify-center rounded-md border border-border px-4 text-[0.875rem]"
                      >
                        {c.email}
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </AdminCard>

          <div className="mt-5 flex items-start gap-3 rounded-lg border border-border bg-white p-5">
            <ShoppingCart
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="text-[0.875rem] text-muted-foreground">
              These details come from the delivery address on each order, so they are always
              what the customer wrote most recently. To correct a name, a phone number or an
              address, open that person’s{" "}
              <Link href="/admin/orders" className="text-foreground underline underline-offset-4">
                order
              </Link>{" "}
              and change it there.
            </p>
          </div>
        </>
      )}
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-white px-5 py-4">
      <p className="text-[0.75rem] tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </p>
      <p data-numeric className="mt-2 text-[1.375rem] font-semibold tracking-[-0.01em]">
        {value}
        {hint && (
          <span className="ml-2 text-[0.8125rem] font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </p>
    </div>
  );
}

function Monogram({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-full bg-paper-sunk text-[0.75rem] font-semibold"
    >
      {initials(name)}
    </span>
  );
}

function Heading({ label }: { label: string }) {
  return (
    <th
      scope="col"
      className="py-2.5 pr-4 text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
    >
      {label}
    </th>
  );
}

function SortableHeading({
  id,
  current,
  label,
  align = "left",
}: {
  id: SortId;
  current: SortId;
  label: string;
  align?: "left" | "right";
}) {
  const active = current === id;
  const { direction } = SORTS[id];
  const Arrow = direction === "ascending" ? ArrowUp : ArrowDown;

  return (
    <th
      scope="col"
      aria-sort={active ? direction : "none"}
      className={cn(
        "py-2.5 text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase",
        align === "right" ? "text-right" : "pr-4"
      )}
    >
      <Link
        href={id === "recent" ? "/admin/customers" : `/admin/customers?sort=${id}`}
        className={cn(
          "inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 underline-offset-4 hover:underline",
          active && "text-foreground"
        )}
      >
        {label}
        <Arrow
          className={cn("size-3.5", active ? "opacity-100" : "opacity-0")}
          aria-hidden="true"
        />
        {!active && <span className="sr-only">{" — sort the list by this"}</span>}
      </Link>
    </th>
  );
}
