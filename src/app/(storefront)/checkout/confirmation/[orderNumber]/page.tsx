import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Check, Package, Phone, Truck } from "lucide-react";
import { repo } from "@/lib/repositories";
import { formatPKR, formatDate, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { COMMERCE } from "@/lib/site";
import { DemoChip } from "@/components/storefront/bits";
import { WhatsAppButton } from "@/components/storefront/whatsapp-cta";

export const metadata: Metadata = {
  title: "Order confirmed",
  robots: { index: false, follow: false },
};

export default async function ConfirmationPage(
  props: PageProps<"/checkout/confirmation/[orderNumber]">
) {
  const { orderNumber } = await props.params;
  const order = await repo.orders.getByNumber(orderNumber);
  if (!order) notFound();

  const eta = order.customer.province === "Sindh"
    ? COMMERCE.deliveryEstimate
    : COMMERCE.deliveryEstimateRemote;

  return (
    <div className="shell pt-12 pb-24">
      <div className="mx-auto max-w-[46rem]">
        {/* ---------------- header ---------------- */}
        <div className="text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-sage-deep text-white">
            <Check className="size-7" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <h1 className="t-h1 mt-6 text-[clamp(1.875rem,1.3rem+2.4vw,3rem)]">
            Order placed
          </h1>
          <p className="t-lede mx-auto mt-4 max-w-[44ch]">
            Thanks {order.customer.fullName.split(" ")[0]}. We will call{" "}
            <span className="text-foreground" data-numeric>
              {order.customer.phone}
            </span>{" "}
            to confirm before it ships.
          </p>

          <div className="mt-6 inline-flex items-center gap-3 rounded-md border border-border bg-white px-4 py-2.5">
            <span className="t-index text-muted-foreground">Order</span>
            <span className="font-mono text-[0.9375rem] font-medium" data-numeric>
              {order.orderNumber}
            </span>
          </div>

          {order.isDemo && (
            <div className="mt-5 flex justify-center">
              <DemoChip>Preview order — no payment was taken</DemoChip>
            </div>
          )}
        </div>

        {/* ---------------- what happens next ---------------- */}
        <ol className="mt-12 grid gap-px overflow-hidden rounded-lg bg-border sm:grid-cols-3">
          {[
            { icon: Phone, title: "We call to confirm", body: "Usually within a few hours during working hours." },
            { icon: Package, title: "We pack it", body: "Checked and packed the same or next working day." },
            { icon: Truck, title: `Delivered in ${eta}`, body: `To ${order.customer.city}.` },
          ].map((s, i) => (
            <li key={s.title} className="bg-[#f6f4f0] p-5">
              <div className="flex items-center gap-2.5">
                <s.icon className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="t-index text-muted-foreground/70" data-numeric>
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>
              <h2 className="t-h3 mt-3 text-[0.9375rem]">{s.title}</h2>
              <p className="t-meta mt-1.5">{s.body}</p>
            </li>
          ))}
        </ol>

        {/* ---------------- items ---------------- */}
        <section className="mt-12 rounded-lg border border-border bg-white p-6">
          <h2 className="t-h3 text-[1.0625rem]">What you ordered</h2>

          <ul className="mt-5 divide-y divide-border">
            {order.items.map((item) => (
              <li key={item.sku} className="flex gap-4 py-4 first:pt-0">
                {item.imageSrc && (
                  <Image
                    src={item.imageSrc}
                    alt=""
                    width={64}
                    height={80}
                    className="h-20 w-16 shrink-0 rounded-md object-cover ring-1 ring-black/[0.06]"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] font-medium">{item.productName}</p>
                  <p className="t-index mt-1 text-muted-foreground">
                    {item.variantLabel}
                    <span className="mx-2 opacity-40">·</span>
                    Qty {item.quantity}
                  </p>
                </div>
                <p className="text-[0.9375rem]" data-numeric>
                  {formatPKR(item.lineTotal)}
                </p>
              </li>
            ))}
          </ul>

          <dl className="mt-5 space-y-2 border-t border-border pt-5 text-[0.875rem]">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd data-numeric>{formatPKR(order.subtotal)}</dd>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  Discount{order.discountCode ? ` (${order.discountCode})` : ""}
                </dt>
                <dd className="text-sage-deep" data-numeric>
                  − {formatPKR(order.discount)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Delivery</dt>
              <dd data-numeric>
                {order.deliveryFee === 0 ? "Free" : formatPKR(order.deliveryFee)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-border pt-3 text-[1.125rem] font-medium">
              <dt>
                {order.paymentMethod === "cod" ? "Pay on delivery" : "Total"}
              </dt>
              <dd data-numeric>{formatPKR(order.total)}</dd>
            </div>
          </dl>
        </section>

        {/* ---------------- details ---------------- */}
        <section className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="rounded-lg border border-border p-5">
            <h2 className="t-index text-muted-foreground">Delivering to</h2>
            <address className="mt-3 text-[0.875rem] not-italic leading-relaxed">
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
              {order.customer.postalCode && ` ${order.customer.postalCode}`}
              <br />
              <span data-numeric>{order.customer.phone}</span>
            </address>
          </div>

          <div className="rounded-lg border border-border p-5">
            <h2 className="t-index text-muted-foreground">Payment</h2>
            <p className="mt-3 text-[0.875rem]">
              {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}
            </p>
            <p className="t-meta mt-2">
              {order.paymentMethod === "cod"
                ? `Have ${formatPKR(order.total)} ready for the rider.`
                : "We will send bank details with your confirmation."}
            </p>
            <p className="t-index mt-4 text-muted-foreground">
              Placed {formatDate(order.createdAt)}
            </p>
          </div>
        </section>

        {order.customerNotes && (
          <div className="mt-6 rounded-lg border border-border p-5">
            <h2 className="t-index text-muted-foreground">Your note</h2>
            <p className="mt-2 text-[0.875rem]">{order.customerNotes}</p>
          </div>
        )}

        {/* ---------------- actions ---------------- */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={`/track?order=${order.orderNumber}`}
            className="btn-tactile inline-flex h-12 items-center rounded-md bg-ink px-7 text-[0.6875rem] font-semibold tracking-[0.15em] text-[#f2efe9] uppercase"
          >
            Track this order
          </Link>
          <Link
            href="/shop"
            className="btn-tactile inline-flex h-12 items-center rounded-md border border-input px-7 text-[0.6875rem] font-semibold tracking-[0.15em] uppercase hover:bg-paper-sunk"
          >
            Keep shopping
          </Link>
        </div>

        <div className="mt-8 text-center">
          <WhatsAppButton message={`Hi! I have a question about order ${order.orderNumber}.`}>
            Question about this order?
          </WhatsAppButton>
        </div>
      </div>
    </div>
  );
}
