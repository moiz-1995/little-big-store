"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Inbox,
  LoaderCircle,
  MessageCircle,
  Package,
  Phone,
  Search,
  SearchX,
  TriangleAlert,
  X,
} from "lucide-react";
import type { Order, OrderStatus } from "@/lib/domain/types";
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  formatDate,
  formatDateTime,
  formatPKR,
  normalizePkPhone,
  relativeDays,
} from "@/lib/format";
import { CONTACT, SITE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { AdminCard, EmptyState } from "@/components/admin/shell";
import { saveInternalNote, updateOrderStatus } from "@/app/admin/orders/actions";

/**
 * The order book.
 *
 * One screen, one job: see what has come in and move it along. Everything the
 * owner picks lives in the address bar, so a filtered view can be bookmarked
 * or sent to someone, and the browser Back button behaves.
 */

/** Every stage, in the order an order actually travels through them. */
const STATUS_ORDER: OrderStatus[] = [
  "new",
  "contacted",
  "confirmed",
  "packing",
  "ready_to_ship",
  "shipped",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
];

const TONE_DOT: Record<string, string> = {
  neutral: "bg-ink-400",
  active: "bg-sky-deep",
  good: "bg-sage-deep",
  warn: "bg-mango-deep",
  bad: "bg-coral-deep",
};

/**
 * Stages that close an order down. Picking one of these does not happen on a
 * single tap — the owner is shown the gentler move first, because "cancelled"
 * typed by accident costs a real sale.
 */
const NEEDS_A_SECOND_LOOK: Partial<
  Record<OrderStatus, { gentler: OrderStatus; why: string }>
> = {
  cancelled: {
    gentler: "contacted",
    why: "Cancelling closes the order for good. If you have not spoken to the customer yet, it is usually better to call them first and mark the order Contacted.",
  },
  returned: {
    gentler: "return_requested",
    why: "Returned means the goods are back with you and the sale is undone. If the customer has only asked to send it back, keep it at Return requested until the parcel is in your hands.",
  },
};

interface Filters {
  status: OrderStatus | null;
  q: string;
  payment: string;
}

const countPieces = (order: Order) =>
  order.items.reduce((n, item) => n + item.quantity, 0);

/** A local 03xx number dials from any phone once it carries the country code. */
function telHref(phone: string): string {
  const digits = normalizePkPhone(phone).replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) return `tel:+92${digits.slice(1)}`;
  return `tel:${digits}`;
}

/**
 * The shop's own WhatsApp number has not been filled in under Settings yet, so
 * there is no shop account to write from. Returning nothing lets the control
 * say so plainly instead of opening a chat that goes nowhere.
 */
function whatsappHrefFor(phone: string, orderNumber: string): string | null {
  if (!CONTACT.whatsapp.phone.replace(/\D/g, "")) return null;
  const digits = normalizePkPhone(phone).replace(/\D/g, "");
  const international =
    digits.length === 11 && digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  if (!international) return null;
  const message = `Hello from ${SITE.name} about your order ${orderNumber}.`;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function DemoChip() {
  return (
    <span className="inline-flex items-center rounded-sm bg-mango/25 px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-[0.08em] text-mango-deep uppercase">
      Demo
    </span>
  );
}

function ToneDot({ status }: { status: OrderStatus }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2 shrink-0 rounded-full", TONE_DOT[ORDER_STATUS_TONE[status]])}
    />
  );
}

/* ------------------------------------------------------------------ */
/* The screen                                                          */
/* ------------------------------------------------------------------ */

export function OrdersTable({
  orders,
  counts,
  shortlistCount,
  libraryCount,
  piecesShown,
  paymentOptions,
  filters,
}: {
  orders: Order[];
  counts: Record<OrderStatus, number>;
  /** Orders left after the search and payment filters, before the stage chips. */
  shortlistCount: number;
  /** Every order in the book, filters ignored. Tells "none yet" from "none match". */
  libraryCount: number;
  piecesShown: number;
  paymentOptions: { id: string; label: string }[];
  filters: Filters;
}) {
  const router = useRouter();
  const { status: activeStatus, q: activeQ, payment: activePayment } = filters;

  const [term, setTerm] = useState(activeQ);
  const [lastSeenQ, setLastSeenQ] = useState(activeQ);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{
    orderNumber: string;
    next: OrderStatus;
  } | null>(null);
  // What the owner just picked, held on screen until the saved order catches up
  // so the dropdown never appears to snap back to the old stage.
  const [draftStatus, setDraftStatus] = useState<Record<string, OrderStatus>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyOrder, setBusyOrder] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    orderNumber: string;
    ok: boolean;
    message: string;
  } | null>(null);

  const [, startAction] = useTransition();
  const [isFiltering, startFiltering] = useTransition();

  const buildHref = useCallback(
    (next: { status?: OrderStatus | null; q?: string; payment?: string }) => {
      const status = next.status !== undefined ? next.status : activeStatus;
      const q = next.q !== undefined ? next.q : activeQ;
      const payment = next.payment !== undefined ? next.payment : activePayment;

      const parts = new URLSearchParams();
      if (status) parts.set("status", status);
      if (q) parts.set("q", q);
      if (payment) parts.set("payment", payment);
      const query = parts.toString();
      return query ? `/admin/orders?${query}` : "/admin/orders";
    },
    [activeStatus, activeQ, activePayment]
  );

  // If the address bar's search changes from anywhere but this box — the Back
  // button, or "Show all orders" — the box follows it rather than arguing.
  if (lastSeenQ !== activeQ) {
    setLastSeenQ(activeQ);
    setTerm(activeQ);
  }

  // Typing waits a beat before it changes the address bar, so a five-letter
  // name is one search and not five.
  function search(value: string) {
    setTerm(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      startFiltering(() => router.replace(buildHref({ q: value }), { scroll: false }));
    }, 350);
  }

  function searchNow(value: string) {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    startFiltering(() => router.replace(buildHref({ q: value }), { scroll: false }));
  }

  // Nothing should still be counting down after this screen closes.
  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    },
    []
  );

  // A "saved" note is a reassurance, not a message to keep reading.
  useEffect(() => {
    if (!feedback?.ok) return;
    const timer = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const shownStatus = (order: Order): OrderStatus => {
    if (confirming?.orderNumber === order.orderNumber) return confirming.next;
    return draftStatus[order.orderNumber] ?? order.status;
  };

  const noteValue = (order: Order) =>
    noteDrafts[order.orderNumber] ?? order.internalNotes ?? "";

  function applyStatus(orderNumber: string, next: OrderStatus) {
    setConfirming(null);
    setFeedback(null);
    setDraftStatus((held) => ({ ...held, [orderNumber]: next }));
    setBusyOrder(orderNumber);

    startAction(async () => {
      const result = await updateOrderStatus(orderNumber, next);
      setBusyOrder(null);
      setFeedback({ orderNumber, ...result });
      // The saved order comes back in the same reply, so the held value has
      // done its job — whether the save worked or not.
      setDraftStatus((held) => {
        const cleared = { ...held };
        delete cleared[orderNumber];
        return cleared;
      });
    });
  }

  function chooseStatus(order: Order, next: OrderStatus) {
    if (next === shownStatus(order)) return;
    if (NEEDS_A_SECOND_LOOK[next]) {
      setFeedback(null);
      setConfirming({ orderNumber: order.orderNumber, next });
      return;
    }
    applyStatus(order.orderNumber, next);
  }

  function storeNote(order: Order) {
    const value = noteValue(order);
    setFeedback(null);
    setSavingNote(order.orderNumber);

    startAction(async () => {
      const result = await saveInternalNote(order.orderNumber, value);
      setSavingNote(null);
      setFeedback({ orderNumber: order.orderNumber, ...result });
      if (result.ok) {
        // Drop the local copy so the box reads from the saved order again.
        setNoteDrafts((drafts) => {
          const cleared = { ...drafts };
          delete cleared[order.orderNumber];
          return cleared;
        });
      }
    });
  }

  const filterWords: string[] = [];
  if (activeStatus) filterWords.push(`at “${ORDER_STATUS_LABEL[activeStatus]}”`);
  if (activeQ) filterWords.push(`matching “${activeQ}”`);
  if (activePayment)
    filterWords.push(`paid by ${PAYMENT_METHOD_LABEL[activePayment] ?? activePayment}`);
  const anyFilter = filterWords.length > 0;

  return (
    <div>
      {/* ---------------- what you are looking for ---------------- */}
      <AdminCard className="mb-4">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_15rem]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              searchNow(term);
            }}
          >
            <label htmlFor="order-search" className="text-[0.8125rem] font-medium">
              Find an order
            </label>
            <div className="relative mt-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="order-search"
                type="search"
                value={term}
                onChange={(e) => search(e.target.value)}
                placeholder="Order number, name or phone"
                autoComplete="off"
                className="h-12 w-full rounded-md border border-input bg-white pr-11 pl-9 text-[1rem] outline-none focus-visible:border-ring"
              />
              {term && (
                <button
                  type="button"
                  onClick={() => {
                    setTerm("");
                    searchNow("");
                  }}
                  aria-label="Clear the search box"
                  className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-paper-sunk hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </form>

          <div>
            <label htmlFor="payment-filter" className="text-[0.8125rem] font-medium">
              Paid by
            </label>
            <select
              id="payment-filter"
              value={activePayment}
              onChange={(e) =>
                startFiltering(() =>
                  router.replace(buildHref({ payment: e.target.value }), {
                    scroll: false,
                  })
                )
              }
              className="mt-2 h-12 w-full rounded-md border border-input bg-white px-3 text-[1rem] outline-none focus-visible:border-ring"
            >
              <option value="">Any way of paying</option>
              {paymentOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Stage chips. Links, so each view has its own address. */}
        <div className="mt-5">
          <p id="stage-chips-label" className="text-[0.8125rem] font-medium">
            Stage
          </p>
          <div
            role="group"
            aria-labelledby="stage-chips-label"
            className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible"
          >
            <StageChip
              href={buildHref({ status: null })}
              label="All"
              count={shortlistCount}
              active={!activeStatus}
            />
            {STATUS_ORDER.map((status) => (
              <StageChip
                key={status}
                href={buildHref({ status })}
                label={ORDER_STATUS_LABEL[status]}
                count={counts[status]}
                active={activeStatus === status}
              />
            ))}
          </div>
        </div>

        {anyFilter && (
          <div className="mt-4 flex items-center gap-3">
            <Link
              href="/admin/orders"
              className="inline-flex h-11 items-center rounded-md border border-input px-4 text-[0.875rem] hover:bg-paper-sunk"
            >
              Show all orders
            </Link>
            <span
              role="status"
              className={cn(
                "t-meta transition-opacity",
                isFiltering ? "opacity-100" : "opacity-0"
              )}
            >
              Looking…
            </span>
          </div>
        )}
      </AdminCard>

      {/* ---------------- the orders ---------------- */}
      {orders.length === 0 ? (
        libraryCount === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No orders yet"
            body="When someone buys something, it lands here — with their address, their phone number and everything they ordered. Nothing to do until then."
          />
        ) : (
          <EmptyState
            icon={SearchX}
            title="No orders match"
            body={`Nothing here is ${filterWords.join(" and ")}. Try a different stage, or start again with everything.`}
            action={
              <Link
                href="/admin/orders"
                className="btn-tactile inline-flex h-12 items-center rounded-md bg-ink px-6 text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
              >
                Show all orders
              </Link>
            }
          />
        )
      ) : (
        <AdminCard
          title={`${orders.length} ${orders.length === 1 ? "order" : "orders"}`}
          description={`${piecesShown} ${piecesShown === 1 ? "item" : "items"} in total${
            anyFilter ? ` · ${filterWords.join(" and ")}` : ""
          }`}
        >
          {/* -------- phone and small tablets: one card per order -------- */}
          <ul className="divide-y divide-border md:hidden">
            {orders.map((order) => {
              const open = openOrder === order.orderNumber;
              const confirm =
                confirming?.orderNumber === order.orderNumber ? confirming : null;
              const note =
                feedback?.orderNumber === order.orderNumber ? feedback : null;

              return (
                <li key={order.id} className="py-5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span data-numeric className="text-[0.9375rem] font-semibold">
                          {order.orderNumber}
                        </span>
                        {order.isDemo && <DemoChip />}
                      </p>
                      <p className="mt-1 truncate text-[0.9375rem]">
                        {order.customer.fullName}
                      </p>
                      <p className="t-meta mt-0.5">
                        {order.customer.city} ·{" "}
                        <span data-numeric>{relativeDays(order.createdAt)}</span>
                      </p>
                    </div>
                    <p
                      data-numeric
                      className="shrink-0 text-[0.9375rem] font-semibold"
                    >
                      {formatPKR(order.total)}
                    </p>
                  </div>

                  <p className="t-meta mt-2">
                    <span data-numeric>{countPieces(order)}</span>{" "}
                    {countPieces(order) === 1 ? "item" : "items"} ·{" "}
                    {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod} ·{" "}
                    {PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <StatusPicker
                      scope="card"
                      order={order}
                      value={shownStatus(order)}
                      busy={busyOrder === order.orderNumber}
                      onPick={(next) => chooseStatus(order, next)}
                    />
                    <button
                      type="button"
                      onClick={() => setOpenOrder(open ? null : order.orderNumber)}
                      aria-expanded={open}
                      aria-controls={`order-card-${order.orderNumber}`}
                      className="inline-flex h-11 items-center gap-1.5 rounded-md border border-input px-4 text-[0.875rem] hover:bg-paper-sunk"
                    >
                      {open ? "Hide details" : "See details"}
                      <ChevronDown
                        className={cn("size-4 transition-transform", open && "rotate-180")}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {note && <FeedbackNote note={note} />}

                  {confirm && (
                    <ConfirmChange
                      orderNumber={order.orderNumber}
                      current={order.status}
                      next={confirm.next}
                      onGentler={(gentler) => applyStatus(order.orderNumber, gentler)}
                      onKeep={() => setConfirming(null)}
                      onConfirm={() => applyStatus(order.orderNumber, confirm.next)}
                    />
                  )}

                  <div id={`order-card-${order.orderNumber}`} hidden={!open}>
                    {open && (
                      <OrderDetail
                        scope="card"
                        order={order}
                        note={noteValue(order)}
                        onNoteChange={(value) =>
                          setNoteDrafts((drafts) => ({
                            ...drafts,
                            [order.orderNumber]: value,
                          }))
                        }
                        onNoteSave={() => storeNote(order)}
                        savingNote={savingNote === order.orderNumber}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* -------- desktop: the order book as a table -------- */}
          <div className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] border-collapse text-[0.875rem]">
                <caption className="sr-only">
                  Orders, newest first. Each row shows the order number, when it came
                  in, who placed it, where it is going, how many items, the total, how
                  it was paid and which stage it has reached. Open a row for the full
                  address, the items and the notes.
                </caption>
                <thead>
                  <tr className="border-b border-border text-left">
                    {[
                      "Order",
                      "Date",
                      "Customer",
                      "City",
                      "Items",
                      "Total",
                      "Payment",
                      "Stage",
                    ].map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="px-3 pb-3 text-[0.6875rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase first:pl-0 last:pr-0"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                {/* One order is one row group, so the panel that opens stays
                    tied to the row it belongs to and the columns still line up. */}
                {orders.map((order) => {
                  const open = openOrder === order.orderNumber;
                  const confirm =
                    confirming?.orderNumber === order.orderNumber ? confirming : null;
                  const note =
                    feedback?.orderNumber === order.orderNumber ? feedback : null;
                  const pieces = countPieces(order);

                  return (
                    <tbody
                      key={order.id}
                      className="border-b border-border last:border-0"
                    >
                      <tr>
                        <th
                          scope="row"
                          className="py-3 pr-3 text-left align-top font-normal"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenOrder(open ? null : order.orderNumber)}
                            aria-expanded={open}
                            aria-controls={`order-row-${order.orderNumber}`}
                            className="flex min-h-11 items-center gap-2 rounded-md text-left"
                          >
                            <ChevronDown
                              className={cn(
                                "size-4 shrink-0 text-muted-foreground transition-transform",
                                open && "rotate-180"
                              )}
                              aria-hidden="true"
                            />
                            <span>
                              <span data-numeric className="font-semibold">
                                {order.orderNumber}
                              </span>
                              {order.isDemo && (
                                <span className="mt-1 block">
                                  <DemoChip />
                                </span>
                              )}
                            </span>
                          </button>
                        </th>

                        <td className="px-3 py-3 align-top">
                          <span data-numeric className="whitespace-nowrap">
                            {relativeDays(order.createdAt)}
                          </span>
                          <span className="t-meta mt-0.5 block" data-numeric>
                            {formatDateTime(order.createdAt)}
                          </span>
                        </td>

                        <td className="px-3 py-3 align-top">
                          {order.customer.fullName}
                          <span className="t-meta mt-0.5 block" data-numeric>
                            {order.customer.phone}
                          </span>
                        </td>

                        <td className="px-3 py-3 align-top">{order.customer.city}</td>

                        <td className="px-3 py-3 align-top">
                          <span data-numeric>{pieces}</span>
                        </td>

                        <td className="px-3 py-3 align-top font-semibold">
                          <span data-numeric className="whitespace-nowrap">
                            {formatPKR(order.total)}
                          </span>
                        </td>

                        <td className="px-3 py-3 align-top">
                          {PAYMENT_METHOD_LABEL[order.paymentMethod] ??
                            order.paymentMethod}
                          <span className="t-meta mt-0.5 block">
                            {PAYMENT_STATUS_LABEL[order.paymentStatus] ??
                              order.paymentStatus}
                          </span>
                        </td>

                        <td className="py-3 pl-3 align-top">
                          <StatusPicker
                            scope="row"
                            order={order}
                            value={shownStatus(order)}
                            busy={busyOrder === order.orderNumber}
                            onPick={(next) => chooseStatus(order, next)}
                          />
                        </td>
                      </tr>

                      {note && (
                        <tr>
                          <td colSpan={8} className="pb-4">
                            <FeedbackNote note={note} />
                          </td>
                        </tr>
                      )}

                      {confirm && (
                        <tr>
                          <td colSpan={8} className="pb-4">
                            <ConfirmChange
                              orderNumber={order.orderNumber}
                              current={order.status}
                              next={confirm.next}
                              onGentler={(gentler) =>
                                applyStatus(order.orderNumber, gentler)
                              }
                              onKeep={() => setConfirming(null)}
                              onConfirm={() =>
                                applyStatus(order.orderNumber, confirm.next)
                              }
                            />
                          </td>
                        </tr>
                      )}

                      <tr id={`order-row-${order.orderNumber}`} hidden={!open}>
                        <td colSpan={8} className="pb-5">
                          {open && (
                            <OrderDetail
                              scope="row"
                              order={order}
                              note={noteValue(order)}
                              onNoteChange={(value) =>
                                setNoteDrafts((drafts) => ({
                                  ...drafts,
                                  [order.orderNumber]: value,
                                }))
                              }
                              onNoteSave={() => storeNote(order)}
                              savingNote={savingNote === order.orderNumber}
                            />
                          )}
                        </td>
                      </tr>
                    </tbody>
                  );
                })}
              </table>
            </div>
          </div>
        </AdminCard>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Filter chip                                                         */
/* ------------------------------------------------------------------ */

function StageChip({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-2 rounded-md border px-3.5 text-[0.875rem] transition-colors",
        active
          ? "border-ink bg-ink text-[#f2efe9]"
          : "border-border bg-white hover:bg-paper-sunk"
      )}
    >
      {label}
      <span
        data-numeric
        className={cn(
          "text-[0.8125rem]",
          active
            ? "text-[#f2efe9]/70"
            : count === 0
              ? "text-muted-foreground/60"
              : "text-muted-foreground"
        )}
      >
        {count}
      </span>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Stage dropdown                                                      */
/* ------------------------------------------------------------------ */

function StatusPicker({
  scope,
  order,
  value,
  busy,
  onPick,
}: {
  scope: "row" | "card";
  order: Order;
  value: OrderStatus;
  busy: boolean;
  onPick: (next: OrderStatus) => void;
}) {
  const id = `stage-${scope}-${order.orderNumber}`;
  return (
    <span className="inline-flex items-center gap-2">
      <ToneDot status={value} />
      <label htmlFor={id} className="sr-only">
        Stage for order {order.orderNumber}
      </label>
      <select
        id={id}
        value={value}
        disabled={busy}
        onChange={(e) => onPick(e.target.value as OrderStatus)}
        className="h-11 w-full min-w-[9.5rem] rounded-md border border-input bg-white px-2.5 text-[0.875rem] outline-none focus-visible:border-ring disabled:opacity-60"
      >
        {STATUS_ORDER.map((status) => (
          <option key={status} value={status}>
            {ORDER_STATUS_LABEL[status]}
          </option>
        ))}
      </select>
      {busy && (
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          <span className="sr-only">Saving the new stage</span>
        </span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Confirmation for the stages that close an order                     */
/* ------------------------------------------------------------------ */

function ConfirmChange({
  orderNumber,
  current,
  next,
  onGentler,
  onKeep,
  onConfirm,
}: {
  orderNumber: string;
  current: OrderStatus;
  next: OrderStatus;
  onGentler: (gentler: OrderStatus) => void;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  const advice = NEEDS_A_SECOND_LOOK[next];
  if (!advice) return null;

  return (
    <div
      role="group"
      aria-label={`Check before moving order ${orderNumber} to ${ORDER_STATUS_LABEL[next]}`}
      className="mt-3 rounded-md border border-mango-deep/40 bg-mango/10 p-4"
    >
      <div className="flex gap-3">
        <TriangleAlert
          className="mt-0.5 size-4 shrink-0 text-mango-deep"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-medium">
            Move {orderNumber} to “{ORDER_STATUS_LABEL[next]}”?
          </p>
          <p className="t-meta mt-1.5 max-w-[52ch]">{advice.why}</p>

          <div className="mt-4 flex flex-wrap gap-2">
            {/* The gentler move comes first, on purpose. */}
            <button
              type="button"
              onClick={() => onGentler(advice.gentler)}
              className="btn-tactile inline-flex h-11 items-center rounded-md bg-ink px-4 text-[0.875rem] font-medium text-[#f2efe9]"
            >
              Mark as “{ORDER_STATUS_LABEL[advice.gentler]}” instead
            </button>
            <button
              type="button"
              onClick={onKeep}
              className="inline-flex h-11 items-center rounded-md border border-input bg-white px-4 text-[0.875rem] hover:bg-paper-sunk"
            >
              Leave it at “{ORDER_STATUS_LABEL[current]}”
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="inline-flex h-11 items-center rounded-md border border-destructive/40 px-4 text-[0.875rem] text-destructive hover:bg-destructive/5"
            >
              Yes, move it to “{ORDER_STATUS_LABEL[next]}”
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Result of the last save                                             */
/* ------------------------------------------------------------------ */

function FeedbackNote({ note }: { note: { ok: boolean; message: string } }) {
  return (
    <p
      role="status"
      className={cn(
        "mt-3 flex items-start gap-2 rounded-md px-3 py-2 text-[0.875rem]",
        note.ok
          ? "bg-sage/20 text-foreground"
          : "border border-destructive/40 text-destructive"
      )}
    >
      {note.ok ? (
        <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      ) : (
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
      {note.message}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* The panel that opens under an order                                 */
/* ------------------------------------------------------------------ */

function OrderDetail({
  scope,
  order,
  note,
  onNoteChange,
  onNoteSave,
  savingNote,
}: {
  scope: "row" | "card";
  order: Order;
  note: string;
  onNoteChange: (value: string) => void;
  onNoteSave: () => void;
  savingNote: boolean;
}) {
  const noteId = `note-${scope}-${order.orderNumber}`;
  const whatsapp = whatsappHrefFor(order.customer.phone, order.orderNumber);
  const unchanged = note === (order.internalNotes ?? "");

  return (
    <div className="mt-4 rounded-md bg-paper/70 p-4 md:p-5">
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* ---------------- what was ordered ---------------- */}
        <div className="min-w-0">
          <h3 className="t-index text-muted-foreground">What they ordered</h3>
          <ul className="mt-3 space-y-3">
            {order.items.map((item) => (
              <li key={`${item.productId}-${item.sku}`} className="flex items-start gap-3">
                {item.imageSrc ? (
                  <Image
                    src={item.imageSrc}
                    alt=""
                    width={56}
                    height={56}
                    className="size-14 shrink-0 rounded-md bg-white object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid size-14 shrink-0 place-items-center rounded-md border border-border bg-white"
                  >
                    <Package className="size-5 text-muted-foreground/50" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[0.875rem] font-medium">{item.productName}</p>
                  <p className="t-meta mt-0.5">
                    {item.variantLabel} · <span data-numeric>{item.sku}</span>
                  </p>
                  <p className="t-meta mt-0.5">
                    <span data-numeric>{item.quantity}</span> ×{" "}
                    <span data-numeric>{formatPKR(item.unitPrice)}</span>
                  </p>
                </div>
                <p data-numeric className="shrink-0 text-[0.875rem] font-medium">
                  {formatPKR(item.lineTotal)}
                </p>
              </li>
            ))}
          </ul>

          <dl className="mt-5 space-y-2 border-t border-border pt-4 text-[0.875rem]">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Items</dt>
              <dd data-numeric>{formatPKR(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Delivery</dt>
              <dd data-numeric>
                {order.deliveryFee === 0 ? "Free" : formatPKR(order.deliveryFee)}
              </dd>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">
                  Discount
                  {order.discountCode && (
                    <span className="t-index ml-2 text-muted-foreground">
                      {order.discountCode}
                    </span>
                  )}
                </dt>
                <dd data-numeric>− {formatPKR(order.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 border-t border-border pt-2 text-[1rem] font-semibold">
              <dt>Total</dt>
              <dd data-numeric>{formatPKR(order.total)}</dd>
            </div>
          </dl>
        </div>

        {/* ---------------- who, where, how paid ---------------- */}
        <div className="min-w-0 space-y-6">
          <div>
            <h3 className="t-index text-muted-foreground">Deliver to</h3>
            <address className="mt-2 text-[0.875rem] leading-relaxed not-italic">
              {order.customer.fullName}
              <br />
              {order.customer.address}
              <br />
              {order.customer.area && (
                <>
                  {order.customer.area}
                  <br />
                </>
              )}
              {order.customer.city}, {order.customer.province}
              {order.customer.postalCode && (
                <>
                  {" "}
                  <span data-numeric>{order.customer.postalCode}</span>
                </>
              )}
              <br />
              <span data-numeric>{order.customer.phone}</span>
              {order.customer.email && (
                <>
                  <br />
                  {order.customer.email}
                </>
              )}
            </address>

            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={telHref(order.customer.phone)}
                className="btn-tactile inline-flex h-11 items-center gap-2 rounded-md border border-input bg-white px-4 text-[0.875rem] font-medium whitespace-nowrap hover:bg-paper-sunk"
              >
                <Phone className="size-4" aria-hidden="true" />
                Call customer
              </a>

              {whatsapp ? (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-tactile inline-flex h-11 items-center gap-2 rounded-md border border-input bg-white px-4 text-[0.875rem] font-medium whitespace-nowrap hover:bg-paper-sunk"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Message on WhatsApp
                </a>
              ) : (
                /* Honest rather than dead: the shop's own WhatsApp number is
                   still blank in Settings, so there is nothing to send from. */
                <>
                  <span
                    aria-disabled="true"
                    className="inline-flex h-11 cursor-not-allowed items-center gap-2 rounded-md border border-dashed border-input px-4 text-[0.875rem] text-muted-foreground whitespace-nowrap"
                  >
                    <MessageCircle className="size-4" aria-hidden="true" />
                    Message on WhatsApp
                  </span>
                  <p className="t-meta basis-full">
                    WhatsApp switches on as soon as your shop&rsquo;s number is added
                    under Settings.
                  </p>
                </>
              )}
            </div>
          </div>

          <div>
            <h3 className="t-index text-muted-foreground">Payment</h3>
            <p className="mt-2 text-[0.875rem]">
              {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}
            </p>
            <p className="t-meta mt-0.5">
              {PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus}
              {order.paymentMethod === "cod" && order.paymentStatus === "cod_pending" && (
                <> — collect {formatPKR(order.total)} at the door.</>
              )}
            </p>
            <p className="t-meta mt-2">
              Placed <span data-numeric>{formatDate(order.createdAt)}</span>
            </p>
          </div>

          {order.customerNotes && (
            <div>
              <h3 className="t-index text-muted-foreground">What the customer said</h3>
              <p className="mt-2 rounded-md border border-border bg-white p-3 text-[0.875rem] leading-relaxed">
                {order.customerNotes}
              </p>
            </div>
          )}

          <div>
            <label htmlFor={noteId} className="t-index block text-muted-foreground">
              Your own note
            </label>
            <p className="t-meta mt-1">Only you see this. The customer never does.</p>
            <textarea
              id={noteId}
              rows={3}
              value={note}
              maxLength={1000}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="Called at 4pm, delivering Thursday…"
              className="mt-2 w-full rounded-md border border-input bg-white p-3 text-[0.9375rem] leading-relaxed outline-none focus-visible:border-ring"
            />
            <button
              type="button"
              onClick={onNoteSave}
              disabled={savingNote || unchanged}
              className="btn-tactile mt-2 inline-flex h-11 items-center gap-2 rounded-md bg-ink px-4 text-[0.875rem] font-medium text-[#f2efe9] disabled:opacity-45"
            >
              {savingNote && (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              )}
              {savingNote ? "Saving…" : "Save note"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
