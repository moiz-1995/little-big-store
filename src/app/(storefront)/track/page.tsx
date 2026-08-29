import type { Metadata } from "next";
import Link from "next/link";
import { Check, Circle, Search, XCircle } from "lucide-react";
import { repo } from "@/lib/repositories";
import {
  ORDER_PIPELINE,
  ORDER_STATUS_LABEL,
  formatDate,
  formatPKR,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { DemoChip } from "@/components/storefront/bits";
import { WhatsAppButton } from "@/components/storefront/whatsapp-cta";

export const metadata: Metadata = {
  title: "Track your order",
  description: "Check where your LITTLE / BIG order has got to.",
  alternates: { canonical: "/track" },
};

export default async function TrackPage(props: PageProps<"/track">) {
  const params = await props.searchParams;
  const raw = Array.isArray(params.order) ? params.order[0] : params.order;
  const orderNumber = raw?.trim().toUpperCase();
  const order = orderNumber ? await repo.orders.getByNumber(orderNumber) : null;
  const notFound = !!orderNumber && !order;

  const stepIndex = order ? ORDER_PIPELINE.indexOf(order.status) : -1;
  const cancelled = order?.status === "cancelled";
  const returning = order?.status === "return_requested" || order?.status === "returned";

  return (
    <div className="shell pt-12 pb-24">
      <div className="mx-auto max-w-[44rem]">
        <p className="t-eyebrow text-muted-foreground">Order status</p>
        <h1 className="t-h1 mt-4 text-[clamp(2rem,1.3rem+3vw,3.25rem)]">
          Where is my order?
        </h1>
        <p className="t-lede mt-5 max-w-[46ch]">
          Enter the order number from your confirmation — it looks like LB-1041.
        </p>

        {/* GET form: the result URL is shareable and reloadable. */}
        <form method="get" className="mt-8 flex flex-wrap gap-3">
          <label htmlFor="order" className="sr-only">
            Order number
          </label>
          <input
            id="order"
            name="order"
            defaultValue={orderNumber ?? ""}
            placeholder="LB-1041"
            className="h-12 min-w-0 flex-1 rounded-md border border-input bg-white px-4 font-mono text-[0.9375rem] outline-none focus-visible:border-ring"
          />
          <button
            type="submit"
            className="btn-tactile inline-flex h-12 items-center gap-2 rounded-md bg-ink px-6 text-[0.6875rem] font-semibold tracking-[0.15em] text-[#f2efe9] uppercase"
          >
            <Search className="size-4" aria-hidden="true" />
            Track
          </button>
        </form>

        {notFound && (
          <div role="status" className="mt-8 rounded-lg border border-dashed border-border p-6">
            <h2 className="t-h3 text-[1.0625rem]">We could not find {orderNumber}</h2>
            <p className="t-meta mt-2 max-w-[46ch]">
              Check the number on your confirmation. If it still does not work, message us
              and we will look it up.
            </p>
            <div className="mt-4">
              <WhatsAppButton message={`Hi! I cannot find my order ${orderNumber}.`}>
                Ask us to check
              </WhatsAppButton>
            </div>
          </div>
        )}

        {order && (
          <section className="mt-10">
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border pb-5">
              <div>
                <h2 className="t-h3">{order.orderNumber}</h2>
                <p className="t-index mt-1.5 text-muted-foreground">
                  Placed {formatDate(order.createdAt)}
                  <span className="mx-2 opacity-40">·</span>
                  {order.items.reduce((n, i) => n + i.quantity, 0)} items
                  <span className="mx-2 opacity-40">·</span>
                  {formatPKR(order.total)}
                </p>
              </div>
              {order.isDemo && <DemoChip>Demo order</DemoChip>}
            </div>

            {cancelled ? (
              <div className="mt-8 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/6 p-5">
                <XCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
                <div>
                  <h3 className="text-[0.9375rem] font-medium">This order was cancelled</h3>
                  <p className="t-meta mt-1.5">
                    Nothing was charged. Message us if this was not expected.
                  </p>
                </div>
              </div>
            ) : (
              <ol className="mt-8">
                {ORDER_PIPELINE.map((step, i) => {
                  const done = stepIndex >= i;
                  const current = stepIndex === i;
                  const last = i === ORDER_PIPELINE.length - 1;
                  return (
                    <li key={step} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <span
                          className={cn(
                            "grid size-7 shrink-0 place-items-center rounded-full border transition-colors",
                            done
                              ? "border-ink bg-ink text-[#f2efe9]"
                              : "border-border bg-white text-transparent"
                          )}
                        >
                          {done ? (
                            <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                          ) : (
                            <Circle className="size-2" aria-hidden="true" />
                          )}
                        </span>
                        {!last && (
                          <span
                            className={cn(
                              "w-px flex-1",
                              stepIndex > i ? "bg-ink" : "bg-border"
                            )}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className={cn("pb-8", last && "pb-0")}>
                        <p
                          className={cn(
                            "text-[0.9375rem]",
                            current ? "font-medium" : done ? "" : "text-muted-foreground"
                          )}
                        >
                          {ORDER_STATUS_LABEL[step]}
                          {current && (
                            <span className="t-index ml-3 rounded-sm bg-world/12 px-2 py-0.5 text-world">
                              Now
                            </span>
                          )}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {returning && (
              <div className="mt-2 rounded-lg border border-mango-deep/30 bg-mango/10 p-5">
                <h3 className="text-[0.9375rem] font-medium">
                  {ORDER_STATUS_LABEL[order.status]}
                </h3>
                <p className="t-meta mt-1.5">
                  We have your request and will be in touch about the pickup.
                </p>
              </div>
            )}

            <div className="mt-10 rounded-lg border border-border p-5">
              <h3 className="t-index text-muted-foreground">Delivering to</h3>
              <p className="mt-2 text-[0.875rem] leading-relaxed">
                {order.customer.fullName}, {order.customer.address}
                {order.customer.area ? `, ${order.customer.area}` : ""}, {order.customer.city}
              </p>
            </div>

            <div className="mt-6">
              <WhatsAppButton message={`Hi! Checking on order ${order.orderNumber}.`}>
                Ask about this order
              </WhatsAppButton>
            </div>
          </section>
        )}

        {!order && !notFound && (
          <div className="mt-12 rounded-lg border border-dashed border-border p-6">
            <p className="t-meta">
              Lost the number? Message us with the mobile number you ordered on and we will
              find it.{" "}
              <Link href="/contact" className="underline underline-offset-4">
                Contact us
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
