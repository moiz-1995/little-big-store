import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import {
  ArrowRight,
  Boxes,
  ChartNoAxesColumn,
  Info,
  Inbox,
  Plus,
  ShoppingCart,
  Ticket,
} from "lucide-react";
import { AdminPage, AdminCard, EmptyState } from "@/components/admin/shell";
import { adminRepo as repo } from "@/lib/repositories";
import {
  ORDER_PIPELINE,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  formatPKR,
  formatDate,
  relativeDays,
  stockState,
  totalStock,
} from "@/lib/format";
import { SITE } from "@/lib/site";
import type {
  Order,
  OrderStatus,
  Product,
  ProductVariant,
} from "@/lib/domain/types";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Every figure on this screen is worked out from the shop's own orders and
 * products at the moment the page is opened. `connection()` keeps it out of the
 * build-time snapshot — a dashboard frozen at build time would quietly show the
 * owner yesterday's stock and yesterday's takings.
 */

/**
 * Days are grouped in Pakistan time, not the server's time. Without this a shop
 * hosted abroad would roll over to "tomorrow" at five in the afternoon.
 */
const PK_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const PK_WEEKDAY = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi",
  weekday: "long",
});

const PK_HOUR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  hour: "numeric",
  hourCycle: "h23",
});

const dayKeyOf = (iso: string) => PK_DAY.format(new Date(iso));

/**
 * Cancelled and returned orders are not money in the till, so they are left out
 * of every takings and units figure. Counting them would flatter the owner with
 * a number they cannot spend.
 */
const countsAsSale = (o: Order) =>
  o.status !== "cancelled" && o.status !== "returned";

const unitsIn = (o: Order) => o.items.reduce((n, i) => n + i.quantity, 0);

export default async function AdminDashboardPage() {
  await connection();

  const now = new Date();
  const nowIso = now.toISOString();
  const hour = Number(PK_HOUR.format(now));
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const [orders, published, drafts, archived] = await Promise.all([
    repo.orders.list(),
    repo.products.list({ status: "published" }),
    repo.products.list({ status: "draft" }),
    repo.products.list({ status: "archived" }),
  ]);

  const byNewest = [...orders].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  /* ---------- 2. Today (or the last day that actually had orders) ---------- */

  const todayKey = PK_DAY.format(now);
  const todaysOrders = byNewest.filter((o) => dayKeyOf(o.createdAt) === todayKey);
  const isToday = todaysOrders.length > 0;

  // Fall back to the newest day on record rather than showing three zeros and
  // letting the owner think the shop has gone quiet.
  const fallbackKey = byNewest[0] ? dayKeyOf(byNewest[0].createdAt) : todayKey;
  const dayOrders = isToday
    ? todaysOrders
    : byNewest.filter((o) => dayKeyOf(o.createdAt) === fallbackKey);

  const daySales = dayOrders.filter(countsAsSale);
  const dayRevenue = daySales.reduce((n, o) => n + o.total, 0);
  const dayUnits = daySales.reduce((n, o) => n + unitsIn(o), 0);
  const dayIso = dayOrders[0]?.createdAt ?? nowIso;

  const dayTitle = isToday ? "Today" : `Latest activity — ${formatDate(dayIso)}`;
  const dayNote = isToday
    ? "Orders that have come in since midnight."
    : orders.length === 0
      ? "No orders yet. Your first one will appear here the moment it arrives."
      : "Nothing has come in today, so these are the numbers from the last day orders arrived.";

  /* ---------- 3. Your store ---------- */

  const productCount = published.length + drafts.length + archived.length;
  const lowProducts = published.filter(
    (p) => stockState(totalStock(p), p.lowStockThreshold) === "low"
  ).length;
  const outProducts = published.filter(
    (p) => stockState(totalStock(p), p.lowStockThreshold) === "out"
  ).length;

  /* ---------- 4. Order pipeline ---------- */

  const countByStatus = new Map<OrderStatus, number>();
  for (const o of orders) {
    countByStatus.set(o.status, (countByStatus.get(o.status) ?? 0) + 1);
  }
  // Derived, never hand-listed: any stage outside the six main steps still gets
  // a tile, so an order can never disappear from this screen.
  const otherStatuses = (Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).filter(
    (s) => !ORDER_PIPELINE.includes(s)
  );

  /* ---------- 6. Needs attention ---------- */

  type StockAlert = {
    product: Product;
    variant: ProductVariant;
    state: "low" | "out";
  };
  const alerts: StockAlert[] = [];
  for (const p of published) {
    for (const v of p.variants) {
      const state = stockState(v.stock, p.lowStockThreshold);
      if (state !== "in") alerts.push({ product: p, variant: v, state });
    }
  }
  alerts.sort(
    (a, b) =>
      a.variant.stock - b.variant.stock ||
      a.product.name.localeCompare(b.product.name)
  );
  const topAlerts = alerts.slice(0, 6);

  /* ---------- 7. Best sellers ---------- */

  const soldByProduct = new Map<
    string,
    { name: string; units: number; money: number }
  >();
  for (const o of byNewest.filter(countsAsSale)) {
    for (const item of o.items) {
      const row = soldByProduct.get(item.productId) ?? {
        name: item.productName,
        units: 0,
        money: 0,
      };
      row.units += item.quantity;
      row.money += item.lineTotal;
      soldByProduct.set(item.productId, row);
    }
  }
  const bestSellers = [...soldByProduct.values()]
    .sort((a, b) => b.units - a.units || b.money - a.money)
    .slice(0, 5);
  const bestUnits = bestSellers[0]?.units ?? 0;

  const recentOrders = byNewest.slice(0, 6);

  return (
    <AdminPage
      title={greeting}
      description={`Here is how ${SITE.name} is doing right now.`}
      actions={
        <p className="text-[0.875rem] text-muted-foreground" data-numeric>
          {PK_WEEKDAY.format(now)}, {formatDate(nowIso)}
        </p>
      }
    >
      <div className="space-y-6 md:space-y-8">
        {/* Said plainly and up front, so nothing below can mislead. */}
        <div className="flex items-start gap-3 rounded-lg border border-dashed border-mango-deep/40 bg-mango/10 px-4 py-3.5">
          <Info className="mt-0.5 size-4 shrink-0 text-mango-deep" aria-hidden="true" />
          <p className="text-[0.875rem] text-ink-600">
            These figures come from the {orders.length} practice orders that came
            with your demo shop, not from real customers. Everything is worked out
            fresh each time you open this page, so once real orders start arriving
            the same numbers will be yours.
          </p>
        </div>

        {/* ------------------------- Today ------------------------- */}
        <AdminCard title={dayTitle} description={dayNote}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Orders" value={String(dayOrders.length)} />
            <Stat label="Money taken" value={formatPKR(dayRevenue)} />
            <Stat label="Items sold" value={String(dayUnits)} />
          </div>
          <p className="mt-4 text-[0.8125rem] text-muted-foreground">
            Cancelled and returned orders are left out of the money and items
            counts.
          </p>
        </AdminCard>

        {/* ----------------------- Your store ---------------------- */}
        <AdminCard
          title="Your store"
          description="What is in your shop at this moment."
          actions={
            <Link
              href="/admin/products"
              className="text-[0.875rem] font-medium underline-offset-4 hover:underline"
            >
              Open products
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <Stat label="Products in total" value={String(productCount)} />
            <Stat label="Live in your shop" value={String(published.length)} />
            <Stat
              label="Still a draft"
              value={String(drafts.length)}
              hint={
                drafts.length === 0
                  ? "Nothing waiting to be finished"
                  : "Shoppers cannot see these yet"
              }
            />
            <Stat
              label="Running low"
              value={String(lowProducts)}
              tone={lowProducts > 0 ? "warn" : undefined}
              href="/admin/inventory"
            />
            <Stat
              label="Sold out"
              value={String(outProducts)}
              tone={outProducts > 0 ? "bad" : undefined}
              href="/admin/inventory"
            />
          </div>
          {/* A product can look healthy here while one of its colours has gone,
              so the per-colour count is spelled out rather than left to guess. */}
          <p className="mt-4 text-[0.8125rem] text-muted-foreground">
            Running low and sold out count every colour of a product added
            together.{" "}
            {alerts.length > 0 ? (
              <>
                Colour by colour,{" "}
                <Link
                  href="/admin/inventory"
                  className="font-medium underline underline-offset-4"
                >
                  {alerts.length} need a look
                </Link>{" "}
                — they are listed further down.
              </>
            ) : (
              "Every colour is above its low-stock level."
            )}
          </p>
        </AdminCard>

        {/* --------------------- Order pipeline -------------------- */}
        <AdminCard
          title="Order pipeline"
          description="Where your orders have got to. Tap a stage to see only those orders."
          actions={
            <Link
              href="/admin/orders"
              className="text-[0.875rem] font-medium underline-offset-4 hover:underline"
            >
              All {orders.length} orders
            </Link>
          }
        >
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {ORDER_PIPELINE.map((status) => (
              <li key={status}>
                <StageTile status={status} count={countByStatus.get(status) ?? 0} />
              </li>
            ))}
          </ul>

          <div className="mt-6 border-t border-border pt-5">
            <h3 className="text-[0.8125rem] font-semibold">Everything else</h3>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">
              Orders that sit outside the six steps above.
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {otherStatuses.map((status) => (
                <li key={status}>
                  <StageTile
                    status={status}
                    count={countByStatus.get(status) ?? 0}
                    compact
                  />
                </li>
              ))}
            </ul>
          </div>
        </AdminCard>

        {/* --------------------- Quick actions --------------------- */}
        <section aria-labelledby="quick-actions">
          <h2 id="quick-actions" className="text-[1rem] font-semibold">
            What would you like to do?
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <li>
              <ActionTile
                href="/admin/products/new"
                icon={Plus}
                label="Add a product"
                blurb="Photos, price and stock, one step at a time."
                primary
              />
            </li>
            <li>
              <ActionTile
                href="/admin/orders"
                icon={ShoppingCart}
                label="View orders"
                blurb="Confirm, pack and post what has come in."
              />
            </li>
            <li>
              <ActionTile
                href="/admin/inventory"
                icon={Boxes}
                label="Update stock"
                blurb="Change how many of each colour you have."
              />
            </li>
            <li>
              <ActionTile
                href="/admin/discounts"
                icon={Ticket}
                label="Create a discount"
                blurb="A code shoppers type at checkout."
              />
            </li>
          </ul>
        </section>

        {/* ------------- Recent orders + Needs attention ------------ */}
        <div className="grid gap-6 lg:grid-cols-2">
          <AdminCard
            title="Recent orders"
            description="Your six newest, latest first."
            actions={
              <Link
                href="/admin/orders"
                className="text-[0.875rem] font-medium underline-offset-4 hover:underline"
              >
                See all
              </Link>
            }
          >
            {recentOrders.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="No orders yet"
                body="When somebody buys something, their order will show up here straight away."
                action={
                  <Link
                    href="/"
                    className="flex h-11 items-center gap-2 rounded-md border border-border px-4 text-[0.875rem] font-medium hover:bg-paper-sunk"
                  >
                    Visit your shop
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[0.875rem]">
                  <caption className="sr-only">
                    The six most recent orders, newest first, with the customer,
                    the stage the order has reached and the total.
                  </caption>
                  <thead>
                    <tr className="border-b border-border text-left text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      <th scope="col" className="pb-2 pr-3 font-semibold">
                        Order
                      </th>
                      <th scope="col" className="pb-2 pr-3 font-semibold">
                        Stage
                      </th>
                      <th scope="col" className="pb-2 text-right font-semibold">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentOrders.map((o) => (
                      <tr
                        key={o.orderNumber}
                        className="border-b border-border last:border-0"
                      >
                        <td className="py-3 pr-3">
                          {/* The orders screen filters on the same search the
                              repository already understands. */}
                          <Link
                            href={`/admin/orders?search=${o.orderNumber}`}
                            className="font-medium underline-offset-4 hover:underline"
                            data-numeric
                          >
                            {o.orderNumber}
                          </Link>
                          <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
                            {o.customer.fullName} · {relativeDays(o.createdAt)}
                          </span>
                        </td>
                        <td className="py-3 pr-3 align-top">
                          <StatusChip status={o.status} />
                        </td>
                        <td
                          className="py-3 text-right align-top font-medium whitespace-nowrap"
                          data-numeric
                        >
                          {formatPKR(o.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>

          <AdminCard
            title="Needs attention"
            description="Colours that have run out or are close to it."
            actions={
              <Link
                href="/admin/inventory"
                className="text-[0.875rem] font-medium underline-offset-4 hover:underline"
              >
                Open stock
              </Link>
            }
          >
            {topAlerts.length === 0 ? (
              <EmptyState
                icon={Boxes}
                title="Nothing to reorder"
                body="Every colour in your shop is above its low-stock level. Nothing needs ordering today."
              />
            ) : (
              <>
                <ul className="-mx-2">
                  {topAlerts.map(({ product, variant, state }) => (
                    <li key={`${product.id}-${variant.id}`}>
                      <Link
                        href="/admin/inventory"
                        className="flex min-h-[3.25rem] items-center gap-3 rounded-md px-2 py-2.5 hover:bg-paper-sunk"
                      >
                        <span
                          className="size-4 shrink-0 rounded-full border border-border"
                          style={{ background: variant.colorHex }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.875rem] font-medium">
                            {product.name}
                          </span>
                          <span className="block truncate text-[0.8125rem] text-muted-foreground">
                            {variant.colorName}
                            {variant.size ? ` · ${variant.size}` : ""}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-2 py-1 text-[0.75rem] font-medium whitespace-nowrap ${
                            state === "out"
                              ? "bg-destructive/10 text-destructive"
                              : "bg-warning/15 text-warning"
                          }`}
                          data-numeric
                        >
                          {state === "out" ? "Sold out" : `${variant.stock} left`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {alerts.length > topAlerts.length && (
                  <p className="mt-4 text-[0.8125rem] text-muted-foreground">
                    <Link
                      href="/admin/inventory"
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {alerts.length - topAlerts.length} more colours
                    </Link>{" "}
                    need a look.
                  </p>
                )}
              </>
            )}
          </AdminCard>
        </div>

        {/* --------------------- Best sellers ---------------------- */}
        <AdminCard
          title="Best sellers"
          description="Counted from every practice order, cancelled and returned ones left out."
        >
          {bestSellers.length === 0 ? (
            <EmptyState
              icon={ChartNoAxesColumn}
              title="Nothing sold yet"
              body="As soon as orders start coming in, your five best-selling products will be listed here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[0.875rem]">
                <caption className="sr-only">
                  The five products with the most pieces sold, with how many
                  pieces and how much money each one brought in.
                </caption>
                <thead>
                  <tr className="border-b border-border text-left text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                    <th scope="col" className="pb-2 pr-4 font-semibold">
                      Product
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-right font-semibold">
                      Sold
                    </th>
                    <th scope="col" className="pb-2 text-right font-semibold">
                      Money
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bestSellers.map((row) => (
                    <tr
                      key={row.name}
                      className="border-b border-border last:border-0"
                    >
                      <td className="min-w-[10rem] py-3 pr-4">
                        <span className="block font-medium">{row.name}</span>
                        {/* Decorative only — the exact figure is in the next
                            column, where a screen reader will read it. */}
                        <span
                          className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-paper-sunk"
                          aria-hidden="true"
                        >
                          <span
                            className="block h-full rounded-full bg-ink"
                            style={{
                              width: `${bestUnits > 0 ? Math.max(6, Math.round((row.units / bestUnits) * 100)) : 0}%`,
                            }}
                          />
                        </span>
                      </td>
                      <td
                        className="py-3 pr-4 text-right align-top font-medium whitespace-nowrap"
                        data-numeric
                      >
                        {row.units}
                      </td>
                      <td
                        className="py-3 text-right align-top whitespace-nowrap"
                        data-numeric
                      >
                        {formatPKR(row.money)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      </div>
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

const TONE_TEXT = {
  warn: "text-warning",
  bad: "text-destructive",
} as const;

function Stat({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: keyof typeof TONE_TEXT;
  href?: string;
}) {
  const body = (
    <>
      <span className="block text-[0.8125rem] text-muted-foreground">
        {label}
      </span>
      <span
        className={`mt-1.5 block font-display text-[1.75rem] leading-none font-semibold tracking-[-0.02em] ${tone ? TONE_TEXT[tone] : ""}`}
        data-numeric
      >
        {value}
      </span>
      {hint && (
        <span className="mt-1.5 block text-[0.75rem] text-muted-foreground">
          {hint}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block min-h-[5.5rem] rounded-md border border-border bg-paper px-4 py-3.5 transition-colors hover:bg-paper-sunk"
      >
        {body}
      </Link>
    );
  }

  return (
    <div className="min-h-[5.5rem] rounded-md border border-border bg-paper px-4 py-3.5">
      {body}
    </div>
  );
}

const TONE_DOT = {
  neutral: "bg-ink-400",
  active: "bg-sky-deep",
  good: "bg-success",
  warn: "bg-warning",
  bad: "bg-destructive",
} as const;

function StageTile({
  status,
  count,
  compact,
}: {
  status: OrderStatus;
  count: number;
  compact?: boolean;
}) {
  const label = ORDER_STATUS_LABEL[status];
  return (
    <Link
      href={`/admin/orders?status=${status}`}
      className={`flex min-h-[3.5rem] flex-col justify-between rounded-md border border-border px-3 py-3 transition-colors hover:bg-paper-sunk ${
        count === 0 ? "bg-white" : "bg-paper"
      }`}
    >
      <span className="flex items-center gap-2">
        <span
          className={`size-2 shrink-0 rounded-full ${TONE_DOT[ORDER_STATUS_TONE[status]]}`}
          aria-hidden="true"
        />
        <span className="truncate text-[0.8125rem] text-muted-foreground">
          {label}
        </span>
      </span>
      <span
        className={`mt-2 block leading-none font-semibold ${compact ? "text-[1.125rem]" : "font-display text-[1.5rem] tracking-[-0.02em]"} ${count === 0 ? "text-muted-foreground" : ""}`}
        data-numeric
      >
        {count}
      </span>
    </Link>
  );
}

const CHIP_TONE = {
  neutral: "bg-paper-sunk text-ink-600",
  active: "bg-sky/30 text-ink",
  good: "bg-success/15 text-success",
  warn: "bg-warning/15 text-warning",
  bad: "bg-destructive/10 text-destructive",
} as const;

function StatusChip({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-block rounded-md px-2 py-1 text-[0.75rem] font-medium whitespace-nowrap ${CHIP_TONE[ORDER_STATUS_TONE[status]]}`}
    >
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}

function ActionTile({
  href,
  icon: Icon,
  label,
  blurb,
  primary,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  blurb: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex min-h-[7rem] flex-col justify-between rounded-lg border p-4 transition-colors ${
        primary
          ? "border-ink bg-ink text-[#f2efe9] hover:bg-ink-800"
          : "border-border bg-white hover:bg-paper-sunk"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        <ArrowRight
          className={`size-4 shrink-0 ${primary ? "opacity-80" : "text-muted-foreground"}`}
          aria-hidden="true"
        />
      </span>
      <span className="mt-4 block">
        <span className="block text-[0.9375rem] font-semibold">{label}</span>
        <span
          className={`mt-1 block text-[0.8125rem] ${primary ? "text-[#f2efe9]/75" : "text-muted-foreground"}`}
        >
          {blurb}
        </span>
      </span>
    </Link>
  );
}
