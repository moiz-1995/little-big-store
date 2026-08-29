import type { Metadata } from "next";
import type { Order, OrderStatus } from "@/lib/domain/types";
import { ORDER_STATUS_LABEL } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/site";
import { adminRepo as repo } from "@/lib/repositories";
import { AdminPage } from "@/components/admin/shell";
import { OrdersTable } from "@/components/admin/orders-table";

export const metadata: Metadata = {
  title: "Orders",
};

const KNOWN_STATUSES = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[];

/**
 * The address bar can hand us the same name twice (?status=new&status=shipped).
 * That is a typo, not a request for two filters — take the first and move on.
 */
function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

const countPieces = (order: Order) =>
  order.items.reduce((n, item) => n + item.quantity, 0);

export default async function AdminOrdersPage(props: PageProps<"/admin/orders">) {
  const params = await props.searchParams;

  const search = firstValue(params.q);
  const statusParam = firstValue(params.status);
  const paymentParam = firstValue(params.payment);

  // Anything we do not recognise is quietly ignored rather than shown as an
  // error — a mistyped address should still land on a usable screen.
  const status = KNOWN_STATUSES.includes(statusParam as OrderStatus)
    ? (statusParam as OrderStatus)
    : null;
  const payment = PAYMENT_METHODS.some((m) => m.id === paymentParam)
    ? paymentParam
    : "";

  const [everyOrder, shortlist] = await Promise.all([
    repo.orders.list(),
    // Counts are worked out from the search and payment filters but BEFORE the
    // stage filter, so a chip that says "3" really does show three orders.
    repo.orders.list({
      search: search || undefined,
      paymentMethod: payment || undefined,
    }),
  ]);

  const counts = Object.fromEntries(
    KNOWN_STATUSES.map((s) => [s, 0])
  ) as Record<OrderStatus, number>;
  for (const order of shortlist) counts[order.status] += 1;

  const orders = status
    ? shortlist.filter((order) => order.status === status)
    : shortlist;

  // Only offer a payment filter for ways people have actually paid. Listing
  // JazzCash before it is switched on would send the owner to an empty screen.
  const paymentOptions = PAYMENT_METHODS.filter((method) =>
    everyOrder.some((order) => order.paymentMethod === method.id)
  ).map((method) => ({ id: method.id as string, label: method.label as string }));

  const waiting = everyOrder.filter(
    (order) => order.status === "new" || order.status === "contacted"
  ).length;

  const piecesShown = orders.reduce((n, order) => n + countPieces(order), 0);

  return (
    <AdminPage
      title="Orders"
      description={
        waiting > 0
          ? `${waiting} ${waiting === 1 ? "order needs" : "orders need"} your attention. Everything else is here too, newest first — open an order to see the address, the items and the notes.`
          : "Every order you have taken, newest first. Open an order to see the address, the items and the notes."
      }
    >
      <OrdersTable
        orders={orders}
        counts={counts}
        shortlistCount={shortlist.length}
        libraryCount={everyOrder.length}
        piecesShown={piecesShown}
        paymentOptions={paymentOptions}
        filters={{ status, q: search, payment }}
      />
    </AdminPage>
  );
}
