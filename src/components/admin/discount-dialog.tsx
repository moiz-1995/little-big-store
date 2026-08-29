"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Plus, Ticket, TriangleAlert, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { COMMERCE } from "@/lib/site";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Discount } from "@/lib/domain/types";

/**
 * Create-a-discount dialog.
 *
 * Two steps on purpose. A discount code is money leaving the till, and the
 * owner cannot see what one costs by reading "25" in a box — so step two
 * spends the code on an example basket and shows the result before anything
 * is committed. It also flags the two ways a code quietly loses money:
 * a very large percentage, and a fixed amount close to the smallest order
 * it is allowed on.
 *
 * Nothing is saved. There is no database yet, so step two says exactly that
 * rather than flashing a green tick and pretending.
 */

type DiscountType = Discount["type"];

const TYPE_OPTIONS: { id: DiscountType; label: string; blurb: string }[] = [
  {
    id: "percent",
    label: "Percent off",
    blurb: "Takes a share off the order — 10% off a Rs. 6,000 order is Rs. 600.",
  },
  {
    id: "fixed",
    label: "Fixed amount off",
    blurb: "Takes the same rupees off every order, however big it is.",
  },
  {
    id: "free_delivery",
    label: "Free delivery",
    blurb: "Leaves the prices alone and removes the delivery charge.",
  },
];

interface FormState {
  code: string;
  type: DiscountType;
  value: string;
  minSpend: string;
}

type FieldErrors = Partial<Record<"code" | "value" | "minSpend", string>>;

const EMPTY: FormState = { code: "", type: "percent", value: "", minSpend: "" };

const toNumber = (s: string) => Number(s.replace(/[\s,]/g, ""));

function validate(form: FormState): FieldErrors {
  const errors: FieldErrors = {};

  const code = form.code.trim();
  if (!code) {
    errors.code = "Type a code, like CARRY10.";
  } else if (!/^[A-Z0-9]+$/.test(code)) {
    errors.code = "Use capital letters and numbers only — no spaces, dashes or symbols.";
  } else if (code.length < 3) {
    errors.code = "Make it at least 3 characters long.";
  } else if (code.length > 20) {
    errors.code = "Keep it to 20 characters or fewer.";
  }

  if (form.type !== "free_delivery") {
    const raw = form.value.trim();
    const value = toNumber(raw);
    if (!raw) {
      errors.value =
        form.type === "percent"
          ? "Type how much percent to take off."
          : "Type how many rupees to take off.";
    } else if (!Number.isFinite(value) || value <= 0) {
      errors.value = "This must be a number bigger than zero.";
    } else if (form.type === "percent" && (value < 1 || value > 90)) {
      errors.value = "Percent off must be between 1 and 90.";
    } else if (form.type === "percent" && !Number.isInteger(value)) {
      errors.value = "Use a whole number, like 10 or 25.";
    }
  }

  const min = form.minSpend.trim();
  if (min) {
    const amount = toNumber(min);
    if (!Number.isFinite(amount) || amount < 0) {
      errors.minSpend = "Type an amount in rupees, or leave this empty for no minimum.";
    }
  }

  return errors;
}

export function DiscountDialog() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"details" | "review">("details");
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const codeRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  // Moving between steps inside one dialog is invisible to a screen reader
  // unless focus follows, so it does.
  useEffect(() => {
    if (step === "review") reviewRef.current?.focus();
  }, [step]);

  function openChange(next: boolean) {
    setOpen(next);
    if (next) {
      setStep("details");
      setForm(EMPTY);
      setErrors({});
    }
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key === "type" ? "value" : key]: undefined }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length === 0) setStep("review");
  }

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="btn-tactile flex h-11 items-center gap-2 rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
        >
          <Plus className="size-4" aria-hidden="true" />
          Create discount
        </button>
      </DialogTrigger>

      <DialogContent
        showCloseButton={false}
        // Land in the first field rather than on the close button — the owner
        // opened this to type a code, not to shut it again.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          codeRef.current?.focus();
        }}
        className="max-h-[calc(100svh-2rem)] gap-0 overflow-y-auto rounded-lg border border-border bg-white p-0 sm:max-w-[34rem]"
      >
        <DialogHeader className="border-b border-border p-5 pr-16 text-left sm:p-6 sm:pr-16">
          <DialogTitle className="font-display text-[1.25rem] font-semibold tracking-[-0.01em] normal-case">
            {step === "details" ? "Create a discount" : "Check it before you finish"}
          </DialogTitle>
          <DialogDescription className="text-[0.875rem]">
            {step === "details"
              ? "Customers type this code in the basket, before they pay."
              : "This is exactly what the code would do to an order."}
          </DialogDescription>
        </DialogHeader>

        <DialogClose
          aria-label="Close"
          className="absolute top-4 right-4 grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-paper-sunk hover:text-foreground"
        >
          <X className="size-5" aria-hidden="true" />
        </DialogClose>

        {step === "details" ? (
          <form onSubmit={submit} noValidate className="p-5 sm:p-6">
            {/* ---------------- code ---------------- */}
            <label htmlFor="discount-code" className="text-[0.8125rem] font-medium">
              Code
            </label>
            <p id="discount-code-hint" className="mt-1 text-[0.8125rem] text-muted-foreground">
              Short and easy to say over the phone. Capital letters and numbers, 3 to 20
              characters.
            </p>
            <input
              id="discount-code"
              ref={codeRef}
              value={form.code}
              // Uppercased as they type: the customer's basket does not care about
              // case, and a code that looks the way it will be printed is easier to check.
              onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s+/g, ""))}
              onBlur={() => setErrors((prev) => ({ ...prev, code: validate(form).code }))}
              autoComplete="off"
              spellCheck={false}
              maxLength={24}
              placeholder="CARRY10"
              aria-invalid={!!errors.code}
              aria-describedby={
                errors.code ? "discount-code-hint discount-code-error" : "discount-code-hint"
              }
              className="mt-2 h-12 w-full rounded-md border border-input bg-white px-3 font-mono text-[1rem] tracking-[0.08em] outline-none focus-visible:border-ring"
            />
            {errors.code && <FieldError id="discount-code-error">{errors.code}</FieldError>}

            {/* ---------------- type ---------------- */}
            <fieldset className="mt-6">
              <legend className="text-[0.8125rem] font-medium">What it does</legend>
              <div className="mt-2 space-y-2">
                {TYPE_OPTIONS.map((option) => (
                  <label
                    key={option.id}
                    className={cn(
                      "flex min-h-11 cursor-pointer gap-3 rounded-md border p-3.5",
                      form.type === option.id
                        ? "border-ink bg-paper-sunk/40"
                        : "border-border bg-white"
                    )}
                  >
                    <input
                      type="radio"
                      name="discount-type"
                      value={option.id}
                      checked={form.type === option.id}
                      onChange={() => set("type", option.id)}
                      className="mt-0.5 size-4 shrink-0 accent-[#12161c]"
                    />
                    <span>
                      <span className="block text-[0.9375rem] font-medium">{option.label}</span>
                      <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
                        {option.blurb}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* ---------------- value ---------------- */}
            {form.type === "free_delivery" ? (
              <p className="mt-6 rounded-md border border-dashed border-border bg-paper px-4 py-3 text-[0.875rem] text-muted-foreground">
                Nothing more to set. This code takes the {formatPKR(COMMERCE.standardDeliveryFee)}{" "}
                delivery charge off the order and leaves your prices alone.
              </p>
            ) : (
              <div className="mt-6">
                <label htmlFor="discount-value" className="text-[0.8125rem] font-medium">
                  {form.type === "percent" ? "How much percent off" : "How many rupees off"}
                </label>
                <div className="mt-2 flex h-12 items-center rounded-md border border-input bg-white focus-within:border-ring">
                  {form.type === "fixed" && (
                    <span className="pl-3 text-[0.9375rem] text-muted-foreground">
                      {COMMERCE.currencySymbol}
                    </span>
                  )}
                  <input
                    id="discount-value"
                    value={form.value}
                    onChange={(e) => set("value", e.target.value)}
                    onBlur={() => setErrors((prev) => ({ ...prev, value: validate(form).value }))}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={form.type === "percent" ? "10" : "750"}
                    aria-invalid={!!errors.value}
                    aria-describedby={errors.value ? "discount-value-error" : undefined}
                    data-numeric
                    className="h-full min-w-0 flex-1 rounded-md bg-transparent px-3 text-[1rem] outline-none"
                  />
                  {form.type === "percent" && (
                    <span className="pr-3 text-[0.9375rem] text-muted-foreground">%</span>
                  )}
                </div>
                {errors.value && <FieldError id="discount-value-error">{errors.value}</FieldError>}
              </div>
            )}

            {/* ---------------- minimum spend ---------------- */}
            <div className="mt-6">
              <label htmlFor="discount-min" className="text-[0.8125rem] font-medium">
                Smallest order it works on
              </label>
              <p id="discount-min-hint" className="mt-1 text-[0.8125rem] text-muted-foreground">
                Leave this empty and the code will work on any order, however small.
              </p>
              <div className="mt-2 flex h-12 items-center rounded-md border border-input bg-white focus-within:border-ring">
                <span className="pl-3 text-[0.9375rem] text-muted-foreground">
                  {COMMERCE.currencySymbol}
                </span>
                <input
                  id="discount-min"
                  value={form.minSpend}
                  onChange={(e) => set("minSpend", e.target.value)}
                  onBlur={() =>
                    setErrors((prev) => ({ ...prev, minSpend: validate(form).minSpend }))
                  }
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="5000"
                  aria-invalid={!!errors.minSpend}
                  aria-describedby={
                    errors.minSpend ? "discount-min-hint discount-min-error" : "discount-min-hint"
                  }
                  data-numeric
                  className="h-full min-w-0 flex-1 rounded-md bg-transparent px-3 text-[1rem] outline-none"
                />
              </div>
              {errors.minSpend && <FieldError id="discount-min-error">{errors.minSpend}</FieldError>}
            </div>

            <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <DialogClose className="flex h-12 items-center justify-center rounded-md border border-border bg-white px-5 text-[0.875rem] hover:bg-paper-sunk">
                Cancel
              </DialogClose>
              <button
                type="submit"
                className="btn-tactile flex h-12 items-center justify-center rounded-md bg-ink px-6 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
              >
                See what it does
              </button>
            </div>
          </form>
        ) : (
          <Review
            ref={reviewRef}
            form={form}
            onBack={() => setStep("details")}
            onAnother={() => {
              setForm(EMPTY);
              setErrors({});
              setStep("details");
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-2 text-[0.8125rem] text-destructive">
      {children}
    </p>
  );
}

function Review({
  ref,
  form,
  onBack,
  onAnother,
}: {
  ref: React.Ref<HTMLDivElement>;
  form: FormState;
  onBack: () => void;
  onAnother: () => void;
}) {
  const value = toNumber(form.value) || 0;
  const minSpend = form.minSpend.trim() ? toNumber(form.minSpend) : 0;

  // An example basket the code actually qualifies for. Free-delivery codes are
  // shown on a smaller basket, because a big one already ships free and the
  // preview would show no saving at all.
  const base = form.type === "free_delivery" ? 3200 : 6400;
  const items = Math.max(base, minSpend);
  const deliveryNormally =
    items >= COMMERCE.freeDeliveryThreshold ? 0 : COMMERCE.standardDeliveryFee;

  const moneyOff =
    form.type === "percent"
      ? Math.round((items * value) / 100)
      : form.type === "fixed"
        ? Math.min(value, items)
        : 0;
  const deliveryCharged = form.type === "free_delivery" ? 0 : deliveryNormally;
  const total = items + deliveryCharged - moneyOff;
  const saved = moneyOff + (deliveryNormally - deliveryCharged);

  const whatItTakesOff =
    form.type === "percent"
      ? `${value}% off the order`
      : form.type === "fixed"
        ? `${formatPKR(value)} off the order`
        : "No delivery charge";

  // Owner protection. Neither of these is wrong, but both are worth a second
  // look before a code goes out on WhatsApp.
  const warnings: string[] = [];
  if (form.type === "percent" && value >= 40) {
    warnings.push(
      `${value}% is a large share of the price. Check it still leaves you a profit on your cheaper items before you share this code.`
    );
  }
  if (form.type === "fixed" && minSpend > 0 && value >= minSpend * 0.5) {
    warnings.push(
      `${formatPKR(value)} is half or more of the smallest order this works on. Consider raising the smallest order so the code stays affordable.`
    );
  }
  if (form.type === "fixed" && minSpend === 0) {
    warnings.push(
      `With no smallest order, ${formatPKR(value)} comes off even a very cheap item. A minimum of about ${formatPKR(Math.max(2500, value * 3))} would keep it sensible.`
    );
  }

  return (
    <div ref={ref} tabIndex={-1} className="p-5 outline-none sm:p-6">
      <dl className="rounded-md border border-border">
        <Row label="Code">
          <span className="font-mono text-[0.9375rem] tracking-[0.08em]">{form.code}</span>
        </Row>
        <Row label="What it does">{whatItTakesOff}</Row>
        <Row label="Smallest order" last>
          {minSpend > 0 ? formatPKR(minSpend) : "Works on any order"}
        </Row>
      </dl>

      {/* ---------------- what the customer sees ---------------- */}
      <section className="mt-5 rounded-md border border-border bg-paper p-4">
        <h3 className="text-[0.75rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          What the customer sees
        </h3>

        <div className="mt-3 rounded-md border border-border bg-white p-4">
          <div className="flex items-center gap-2 border-b border-dashed border-border pb-3">
            <Ticket className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="font-mono text-[0.8125rem] tracking-[0.08em]">{form.code}</span>
            <span className="ml-auto text-[0.8125rem] text-success">Applied</span>
          </div>

          <dl className="mt-3 space-y-2 text-[0.875rem]">
            <Line label="Items">{formatPKR(items)}</Line>
            <Line label="Delivery">
              {deliveryCharged === 0 ? (
                <span className="flex items-center gap-2">
                  {deliveryNormally > 0 && (
                    <span className="text-muted-foreground line-through">
                      {formatPKR(deliveryNormally)}
                    </span>
                  )}
                  <span>Free</span>
                </span>
              ) : (
                formatPKR(deliveryCharged)
              )}
            </Line>
            {moneyOff > 0 && (
              <Line label={`Discount (${form.code})`}>−{formatPKR(moneyOff)}</Line>
            )}
            <div className="flex items-baseline justify-between border-t border-border pt-2 text-[1rem] font-semibold">
              <dt>Total to pay</dt>
              <dd data-numeric>{formatPKR(total)}</dd>
            </div>
          </dl>
        </div>

        <p className="mt-3 text-[0.8125rem] text-muted-foreground">
          On an order of {formatPKR(items)}, this code costs you{" "}
          <span data-numeric className="font-medium text-foreground">
            {formatPKR(saved)}
          </span>
          .
        </p>
      </section>

      {warnings.length > 0 && (
        <div className="mt-5 rounded-md border border-dashed border-mango-deep/40 bg-mango/10 p-4">
          <div className="flex items-start gap-3">
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0 text-mango-deep"
              aria-hidden="true"
            />
            <div>
              <p className="text-[0.875rem] font-medium">Worth a second look</p>
              <ul className="mt-2 space-y-2">
                {warnings.map((w) => (
                  <li key={w} className="text-[0.8125rem] text-muted-foreground">
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- the honest part ---------------- */}
      <div className="mt-5 rounded-md border border-border bg-paper-sunk/40 p-4">
        <p className="text-[0.875rem] font-medium">This code is not saved</p>
        <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
          Your store has nowhere to keep it yet, so it will not appear in your discount list
          and it will not work in the basket. Once your database is connected, this same
          screen will save it for real and the code will start working straight away.
        </p>
        <p className="mt-2 text-[0.8125rem] text-muted-foreground">
          Write the details down if you want to set this one up again later.
        </p>
      </div>

      <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <button
          type="button"
          onClick={onBack}
          className="flex h-12 items-center justify-center gap-2 rounded-md border border-border bg-white px-5 text-[0.875rem] hover:bg-paper-sunk"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Change something
        </button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onAnother}
            className="flex h-12 items-center justify-center rounded-md border border-border bg-white px-5 text-[0.875rem] hover:bg-paper-sunk"
          >
            Try another one
          </button>
          <DialogClose className="btn-tactile flex h-12 items-center justify-center rounded-md bg-ink px-6 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase">
            Done
          </DialogClose>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  children,
  last,
}: {
  label: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-baseline justify-between gap-2 px-4 py-3",
        !last && "border-b border-border"
      )}
    >
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="text-[0.9375rem]">{children}</dd>
    </div>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd data-numeric>{children}</dd>
    </div>
  );
}
