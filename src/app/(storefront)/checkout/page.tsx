"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, Loader2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "@/lib/store/cart";
import { formatPKR, isValidEmail, isValidPkPhone } from "@/lib/format";
import { COMMERCE, MAJOR_CITIES, PAYMENT_METHODS, PROVINCES } from "@/lib/site";
import { placeOrder } from "./actions";
import { WhatsAppButton } from "@/components/storefront/whatsapp-cta";

/**
 * Checkout.
 *
 * The full customer experience, wired to a Server Action that prices the order
 * server-side. Payment is not connected in Phase 1 and the page says so rather
 * than implying a charge will happen.
 */
export default function CheckoutPage() {
  const router = useRouter();
  const { lines, totals, hydrated, clear } = useCart();

  const [values, setValues] = useState({
    fullName: "",
    phone: "",
    email: "",
    address: "",
    area: "",
    city: "",
    province: "Sindh",
    postalCode: "",
    notes: "",
    paymentMethod: "cod",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  // An empty bag has nothing to check out.
  useEffect(() => {
    if (hydrated && lines.length === 0 && !submitting) {
      router.replace("/cart");
    }
  }, [hydrated, lines.length, submitting, router]);

  useEffect(() => {
    if (formError) errorRef.current?.scrollIntoView({ block: "center" });
  }, [formError]);

  const set = (k: keyof typeof values) => (v: string) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((e) => {
      if (!e[k]) return e;
      const next = { ...e };
      delete next[k];
      return next;
    });
  };

  /** Fast local feedback. The server action re-checks all of this. */
  function validate(): boolean {
    const e: Record<string, string> = {};
    if (values.fullName.trim().length < 2) e.fullName = "Please enter your full name.";
    if (!isValidPkPhone(values.phone)) e.phone = "Enter a Pakistani mobile number, like 0300 1234567.";
    if (values.email.trim() && !isValidEmail(values.email)) e.email = "That email address does not look right.";
    if (values.address.trim().length < 8)
      e.address = "Please give a full address — house or flat number, street and area.";
    if (values.city.trim().length < 2) e.city = "Please enter your city.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError(null);
    if (!validate()) {
      // Move focus to the first thing that needs fixing.
      const first = document.querySelector<HTMLElement>("[aria-invalid='true']");
      first?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeOrder({
        ...values,
        discountCode: totals.discountCode ?? undefined,
        items: lines.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          quantity: l.quantity,
        })),
      });

      if (result.ok) {
        clear();
        router.push(`/checkout/confirmation/${result.orderNumber}`);
      } else {
        setErrors(result.fieldErrors);
        setFormError(result.formError ?? "Please check the highlighted fields.");
        setSubmitting(false);
      }
    } catch {
      setFormError("Something went wrong placing the order. Please try again, or message us on WhatsApp.");
      setSubmitting(false);
    }
  }

  if (!hydrated || lines.length === 0) {
    return <div className="shell py-24" style={{ minHeight: "60vh" }} aria-hidden="true" />;
  }

  return (
    <div className="shell pt-8 pb-24">
      <Link
        href="/cart"
        className="t-index inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to bag
      </Link>

      <h1 className="t-h1 mt-6 text-[clamp(2rem,1.3rem+3vw,3.25rem)]">Checkout</h1>

      {/* Phase-1 honesty */}
      <div className="mt-6 flex items-start gap-3 rounded-md border border-dashed border-mango-deep/40 bg-mango/10 px-4 py-3">
        <Lock className="mt-0.5 size-4 shrink-0 text-mango-deep" aria-hidden="true" />
        <p className="text-[0.875rem] text-foreground/80">
          <span className="font-medium">Preview store.</span> No payment is taken and no
          card details are collected. Placing an order here creates a demo order you can
          view in the admin area.
        </p>
      </div>

      <form onSubmit={onSubmit} noValidate className="mt-10 grid gap-12 lg:grid-cols-[1fr_22rem] lg:gap-16">
        <div>
          {formError && (
            <div
              ref={errorRef}
              role="alert"
              className="mb-8 flex items-start gap-3 rounded-md border border-destructive/40 bg-destructive/8 px-4 py-3"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
              <p className="text-[0.875rem] text-destructive">{formError}</p>
            </div>
          )}

          {/* ---------------- contact ---------------- */}
          <Section title="Contact" number="01">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Full name"
                value={values.fullName}
                onChange={set("fullName")}
                error={errors.fullName}
                autoComplete="name"
                required
              />
              <Field
                label="Mobile number"
                value={values.phone}
                onChange={set("phone")}
                error={errors.phone}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                hint="We call or message this number to confirm."
                required
              />
            </div>
            <Field
              className="mt-5"
              label="Email"
              optional
              value={values.email}
              onChange={set("email")}
              error={errors.email}
              type="email"
              autoComplete="email"
              hint="For the order confirmation. Leave blank if you prefer."
            />
          </Section>

          {/* ---------------- delivery ---------------- */}
          <Section title="Delivery address" number="02">
            <Field
              label="Address"
              value={values.address}
              onChange={set("address")}
              error={errors.address}
              autoComplete="street-address"
              hint="House or flat number, street, and any landmark."
              multiline
              required
            />
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field
                label="Area"
                optional
                value={values.area}
                onChange={set("area")}
                autoComplete="address-level3"
                hint="Neighbourhood or block."
              />
              <Field
                label="City"
                value={values.city}
                onChange={set("city")}
                error={errors.city}
                autoComplete="address-level2"
                list="cities"
                required
              />
              <datalist id="cities">
                {MAJOR_CITIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>

              <div>
                <label htmlFor="province" className="t-index block text-muted-foreground">
                  Province <span className="text-destructive">*</span>
                </label>
                <select
                  id="province"
                  value={values.province}
                  onChange={(e) => set("province")(e.target.value)}
                  autoComplete="address-level1"
                  className="mt-2 h-12 w-full rounded-md border border-input bg-white px-3 text-[0.9375rem] outline-none focus-visible:border-ring"
                >
                  {PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <Field
                label="Postal code"
                optional
                value={values.postalCode}
                onChange={set("postalCode")}
                autoComplete="postal-code"
                inputMode="numeric"
              />
            </div>
          </Section>

          {/* ---------------- payment ---------------- */}
          <Section title="Payment" number="03">
            <fieldset>
              <legend className="sr-only">Payment method</legend>
              <div className="space-y-3">
                {PAYMENT_METHODS.map((m) => {
                  const planned = m.status === "planned";
                  const selected = values.paymentMethod === m.id;
                  return (
                    <label
                      key={m.id}
                      className={cn(
                        "flex cursor-pointer items-start gap-4 rounded-md border p-4 transition-colors",
                        selected ? "border-ink bg-paper/60" : "border-input",
                        planned && "cursor-not-allowed opacity-55"
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={m.id}
                        checked={selected}
                        disabled={planned}
                        onChange={() => set("paymentMethod")(m.id)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 grid size-[1.125rem] shrink-0 place-items-center rounded-full border",
                          selected ? "border-ink" : "border-input"
                        )}
                      >
                        {selected && <span className="size-2.5 rounded-full bg-ink" />}
                      </span>
                      <span className="flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-[0.9375rem] font-medium">{m.label}</span>
                          {planned && (
                            <span className="t-index rounded-sm border border-dashed border-current/40 px-1.5 py-0.5 text-muted-foreground">
                              Not yet available
                            </span>
                          )}
                        </span>
                        <span className="t-meta mt-1 block">{m.blurb}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {errors.paymentMethod && (
                <p role="alert" className="t-index mt-2 text-destructive">
                  {errors.paymentMethod}
                </p>
              )}
            </fieldset>

            {values.paymentMethod === "bank_transfer" && (
              <div className="mt-5 rounded-md border border-dashed border-border bg-paper/50 p-4">
                <p className="t-index text-muted-foreground">Bank details</p>
                <p className="t-meta mt-2">
                  Account details will be sent with your order confirmation. Send the
                  receipt on WhatsApp and we will dispatch the same day.
                </p>
              </div>
            )}
          </Section>

          {/* ---------------- notes ---------------- */}
          <Section title="Anything we should know?" number="04">
            <Field
              label="Order notes"
              optional
              value={values.notes}
              onChange={set("notes")}
              multiline
              hint="Delivery timing, gate codes, a gift message — anything that helps."
            />
          </Section>
        </div>

        {/* ---------------- summary ---------------- */}
        <aside className="lg:sticky lg:top-[100px] lg:self-start">
          <div className="rounded-lg border border-border bg-white p-6">
            <h2 className="t-h3 text-[1.0625rem]">Your order</h2>

            <ul className="mt-5 space-y-4">
              {lines.map((l) => (
                <li key={l.key} className="flex gap-3">
                  <div className="relative shrink-0">
                    <Image
                      src={l.image}
                      alt=""
                      width={56}
                      height={70}
                      className="h-[70px] w-[56px] rounded-md object-cover ring-1 ring-black/[0.06]"
                    />
                    <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-ink text-[0.625rem] font-medium text-[#f2efe9] tabular-nums">
                      {l.quantity}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.875rem] font-medium">{l.productName}</p>
                    <p className="t-index mt-0.5 text-muted-foreground">{l.variantLabel}</p>
                  </div>
                  <p className="text-[0.875rem]" data-numeric>
                    {formatPKR(l.unitPrice * l.quantity)}
                  </p>
                </li>
              ))}
            </ul>

            <dl className="mt-6 space-y-2 border-t border-border pt-5 text-[0.875rem]">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd data-numeric>{formatPKR(totals.subtotal)}</dd>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Discount ({totals.discountCode})</dt>
                  <dd className="text-sage-deep" data-numeric>
                    − {formatPKR(totals.discount)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Delivery</dt>
                <dd data-numeric>
                  {totals.deliveryFee === 0 ? "Free" : formatPKR(totals.deliveryFee)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-border pt-3 text-[1.125rem] font-medium">
                <dt>Total</dt>
                <dd data-numeric>{formatPKR(totals.total)}</dd>
              </div>
            </dl>

            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-ink text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase transition-colors hover:bg-ink-800 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Placing order…
                </>
              ) : values.paymentMethod === "cod" ? (
                `Place order — ${formatPKR(totals.total)}`
              ) : (
                "Place order"
              )}
            </button>

            <p className="t-index mt-4 text-center text-muted-foreground">
              {values.paymentMethod === "cod"
                ? `Pay ${formatPKR(totals.total)} to the rider`
                : "We will send bank details next"}
            </p>

            <div className="mt-5 border-t border-border pt-4">
              <WhatsAppButton message="Hi! I need help completing my order.">
                Trouble ordering?
              </WhatsAppButton>
            </div>
          </div>

          <p className="t-index mt-4 text-center text-muted-foreground">
            Delivery {COMMERCE.deliveryEstimate} · {COMMERCE.returnWindowDays}-day returns
          </p>
        </aside>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Section({
  title,
  number,
  children,
}: {
  title: string;
  number: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-border pb-10 not-last:mb-10 last:border-0 last:pb-0">
      <div className="mb-6 flex items-baseline gap-3">
        <span className="t-index text-muted-foreground/60" data-numeric>
          {number}
        </span>
        <h2 className="t-h3 text-[1.125rem]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  error,
  hint,
  type = "text",
  optional,
  required,
  multiline,
  className,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  type?: string;
  optional?: boolean;
  required?: boolean;
  multiline?: boolean;
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type">) {
  const id = `f-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(" ");

  const shared = {
    id,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
    "aria-invalid": !!error,
    "aria-describedby": describedBy || undefined,
    className: cn(
      "mt-2 w-full rounded-md border bg-white px-3 text-[0.9375rem] outline-none transition-colors",
      multiline ? "min-h-[5.5rem] resize-y py-2.5" : "h-12",
      error ? "border-destructive focus-visible:border-destructive" : "border-input focus-visible:border-ring"
    ),
  };

  return (
    <div className={className}>
      <label htmlFor={id} className="t-index block text-muted-foreground">
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
        {optional && <span className="ml-2 opacity-60">optional</span>}
      </label>

      {multiline ? (
        <textarea {...shared} />
      ) : (
        <input type={type} {...shared} {...rest} />
      )}

      {hint && !error && (
        <p id={`${id}-hint`} className="t-meta mt-1.5">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="t-index mt-1.5 text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
