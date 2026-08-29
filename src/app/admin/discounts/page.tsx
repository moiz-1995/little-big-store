import type { Metadata } from "next";
import { Ticket } from "lucide-react";
import { AdminCard, AdminPage, EmptyState } from "@/components/admin/shell";
import { DiscountDialog } from "@/components/admin/discount-dialog";
import { adminRepo as repo } from "@/lib/repositories";
import { formatAmount, formatDate, formatPKR } from "@/lib/format";
import type { Discount } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Discounts" };

/**
 * Discount codes.
 *
 * Read-only in Phase 1. There is deliberately no on/off switch and no delete
 * button: neither would survive a page refresh, and a discount that looks
 * turned off but still works in the basket is the kind of surprise that costs
 * the owner real money. The screen says so in plain words instead.
 */

const TYPE_LABEL: Record<Discount["type"], string> = {
  percent: "Percent off",
  fixed: "Fixed amount off",
  free_delivery: "Free delivery",
};

/** "10%" and "Rs. 750" are different kinds of number and must never blur together. */
function amountLabel(d: Discount): string {
  if (d.type === "percent") return `${d.value}%`;
  if (d.type === "fixed") return formatPKR(d.value);
  return "No delivery charge";
}

const hasEnded = (d: Discount) =>
  d.expiresAt ? new Date(d.expiresAt).getTime() < Date.now() : false;

function endsLabel(d: Discount): string {
  if (!d.expiresAt) return "No end date";
  return `${hasEnded(d) ? "Ended" : "Ends"} ${formatDate(d.expiresAt)}`;
}

type State = { label: string; working: boolean };

function stateOf(d: Discount): State {
  if (!d.active) return { label: "Turned off", working: false };
  if (hasEnded(d)) return { label: "Finished", working: false };
  return { label: "Working now", working: true };
}

export default async function DiscountsPage() {
  const discounts = await repo.discounts.list();
  const working = discounts.filter((d) => stateOf(d).working).length;

  return (
    <AdminPage
      title="Discounts"
      description="Codes your customers type in the basket before they pay. Each one takes something off the price or off the delivery charge."
      actions={discounts.length > 0 ? <DiscountDialog /> : undefined}
    >
      {discounts.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="No discount codes yet"
          body="A code is a short word a customer types in the basket — like CARRY10 for 10% off. Create one when you want to run an offer."
          action={<DiscountDialog />}
        />
      ) : (
        <>
          <AdminCard
            title={`${discounts.length} ${discounts.length === 1 ? "code" : "codes"}`}
            description={`${working} working right now.`}
          >
            {/* ---------------- desktop table ---------------- */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[56rem] border-collapse text-left">
                <caption className="sr-only">
                  Your discount codes. Each row shows the code, what it takes off, how much,
                  the smallest order it works on, how many times it has been used, when it
                  ends and whether it is working right now.
                </caption>
                <thead>
                  <tr className="border-b border-border">
                    <Heading label="Code" />
                    <Heading label="What it does" />
                    <Heading label="How much" />
                    <Heading label="Smallest order" />
                    <Heading label="Times used" align="right" />
                    <Heading label="Ends" />
                    <Heading label="Right now" align="right" />
                  </tr>
                </thead>
                <tbody>
                  {discounts.map((d) => {
                    const state = stateOf(d);
                    return (
                      <tr key={d.id} className="border-b border-border last:border-b-0">
                        <td className="py-3.5 pr-4">
                          <span className="font-mono text-[0.9375rem] tracking-[0.08em]">
                            {d.code}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4 text-[0.875rem]">{TYPE_LABEL[d.type]}</td>
                        <td
                          data-numeric
                          className="py-3.5 pr-4 text-[0.875rem] font-medium whitespace-nowrap"
                        >
                          {amountLabel(d)}
                        </td>
                        <td data-numeric className="py-3.5 pr-4 text-[0.875rem]">
                          {d.minSubtotal ? formatPKR(d.minSubtotal) : "Any order"}
                        </td>
                        <td data-numeric className="py-3.5 pr-4 text-right text-[0.875rem]">
                          {formatAmount(d.usageCount)}
                        </td>
                        <td className="py-3.5 pr-4 text-[0.875rem] text-muted-foreground">
                          {endsLabel(d)}
                        </td>
                        <td className="py-3.5 text-right">
                          <StatePill state={state} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ---------------- phone: one card per code ---------------- */}
            <ul className="space-y-3 md:hidden">
              {discounts.map((d) => {
                const state = stateOf(d);
                return (
                  <li key={d.id} className="rounded-md border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[1rem] tracking-[0.08em]">{d.code}</span>
                      <StatePill state={state} />
                    </div>

                    <p className="mt-2 text-[0.9375rem]">
                      {TYPE_LABEL[d.type]} —{" "}
                      <span data-numeric className="font-medium">
                        {amountLabel(d)}
                      </span>
                    </p>

                    <dl className="mt-4 grid grid-cols-2 gap-y-3 text-[0.875rem]">
                      <div>
                        <dt className="text-[0.75rem] text-muted-foreground">Smallest order</dt>
                        <dd data-numeric className="mt-0.5">
                          {d.minSubtotal ? formatPKR(d.minSubtotal) : "Any order"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[0.75rem] text-muted-foreground">Times used</dt>
                        <dd data-numeric className="mt-0.5">
                          {formatAmount(d.usageCount)}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[0.75rem] text-muted-foreground">Ends</dt>
                        <dd className="mt-0.5">{endsLabel(d)}</dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>
          </AdminCard>

          <div className="mt-5 flex items-start gap-3 rounded-lg border border-border bg-white p-5">
            <Ticket
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <div>
              <p className="text-[0.875rem] font-medium">
                Turning a code on or off is not connected yet
              </p>
              <p className="mt-1.5 max-w-[68ch] text-[0.875rem] text-muted-foreground">
                These codes are part of the practice data, so they cannot be changed, stopped
                or removed from this screen. Once your database is connected, each code will
                have a switch here — and stopping one will always offer to turn it off first,
                so the codes you have already handed out keep their history.
              </p>
            </div>
          </div>
        </>
      )}
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */

function Heading({ label, align = "left" }: { label: string; align?: "left" | "right" }) {
  return (
    <th
      scope="col"
      className={cn(
        "py-2.5 text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase",
        align === "right" ? "text-right" : "pr-4"
      )}
    >
      {label}
    </th>
  );
}

function StatePill({ state }: { state: State }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[0.8125rem] whitespace-nowrap",
        state.working
          ? "border-success/30 bg-success/10 text-success"
          : "border-border bg-paper-sunk text-muted-foreground"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          state.working ? "bg-success" : "bg-muted-foreground"
        )}
      />
      {state.label}
    </span>
  );
}
