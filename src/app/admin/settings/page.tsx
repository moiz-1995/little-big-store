import type { Metadata } from "next";
import {
  CircleCheck,
  Clock,
  Lock,
  MessageCircle,
  Save,
  TriangleAlert,
} from "lucide-react";
import { AdminPage, AdminCard } from "@/components/admin/shell";
import { COMMERCE, CONTACT, PAYMENT_METHODS, SITE } from "@/lib/site";
import { formatPKR } from "@/lib/format";

export const metadata: Metadata = {
  title: "Settings",
};

/**
 * Store settings.
 *
 * Every box is filled in from the shop's own setup, so what the owner reads
 * here is exactly what customers are getting. The boxes accept typing because
 * a dead, greyed-out screen teaches nothing about how this will work — but
 * nothing is kept, and the page says so once at the top rather than nagging
 * beside every field.
 */

const whatsappIsOn = CONTACT.whatsapp.phone.trim().length > 0;

export default function AdminSettingsPage() {
  return (
    <AdminPage
      title="Settings"
      description="The details your shop uses everywhere — your name, how much delivery costs, how long a customer has to send something back, and how they can pay."
    >
      <NothingSavesYet />

      <div className="mt-6 space-y-6">
        {/* ---------------- store details ---------------- */}
        <AdminCard
          title="Store details"
          description="Your name and how customers reach you. These show in the header, the footer, the contact page and on every order."
        >
          <div className="grid gap-5 md:grid-cols-2">
            <Field
              id="shop-name"
              label="Shop name"
              hint="Shown at the top of every page and on every order."
            >
              <TextBox id="shop-name" defaultValue={SITE.name} />
            </Field>

            <Field
              id="shop-name-short"
              label="Short name"
              hint="Used where the full name will not fit — the browser tab, the phone icon."
            >
              <TextBox id="shop-name-short" defaultValue={SITE.nameCompact} />
            </Field>

            <Field
              id="shop-descriptor"
              label="What you sell, in three words"
              hint="Sits under your name in the header."
            >
              <TextBox id="shop-descriptor" defaultValue={SITE.descriptor} />
            </Field>

            <Field
              id="shop-tagline"
              label="Tagline"
              hint="One short line. Yours is on the front page."
            >
              <TextBox id="shop-tagline" defaultValue={SITE.tagline} />
            </Field>

            <div className="md:col-span-2">
              <Field
                id="shop-description"
                label="The few lines shown on Google"
                hint="Also what people see when your shop link is shared on WhatsApp or Facebook. Keep it under about forty words."
              >
                <TextArea id="shop-description" defaultValue={SITE.description} rows={3} />
              </Field>
            </div>

            <Field
              id="contact-email"
              label="Contact email"
              hint="Where customer emails land. Shown on the contact page."
            >
              <TextBox id="contact-email" type="email" defaultValue={CONTACT.email} />
            </Field>

            <Field
              id="support-hours"
              label="When you answer"
              hint="Written the way you would say it out loud."
            >
              <TextBox id="support-hours" defaultValue={CONTACT.supportHours} />
            </Field>

            <div className="md:col-span-2">
              <Field
                id="shop-address"
                label="Shop address"
                hint="Shown on the contact page and used on returns."
              >
                <TextArea
                  id="shop-address"
                  defaultValue={CONTACT.addressLines.join("\n")}
                  rows={2}
                />
              </Field>
              {/* Field-specific, and worth flagging: this one is visibly a
                  placeholder and a customer would see it. */}
              <p className="mt-2 flex items-start gap-2 text-[0.8125rem] text-mango-deep">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                This is still the practice address. Your real one needs to replace it before
                the shop opens.
              </p>
            </div>

            <Field
              id="shop-web-address"
              label="Your shop's web address"
              hint="What you print on a card or send to a customer."
            >
              <TextBox id="shop-web-address" defaultValue={SITE.url} />
            </Field>

            <div>
              <p className="text-[0.8125rem] font-medium">Money</p>
              <p className="mt-1 text-[0.8125rem] text-muted-foreground">
                Every price in your shop is in Pakistani Rupees, written{" "}
                <span data-numeric className="font-medium text-foreground">
                  {formatPKR(1250)}
                </span>
                . This one does not change.
              </p>
            </div>
          </div>
        </AdminCard>

        {/* ---------------- delivery ---------------- */}
        <AdminCard
          title="Delivery"
          description="What a customer pays to have an order brought to them, and how long you tell them it will take."
        >
          <div className="grid gap-5 md:grid-cols-2">
            <Field
              id="free-delivery-threshold"
              label="Free delivery from"
              hint="Spend this much or more and delivery costs nothing."
            >
              <MoneyBox
                id="free-delivery-threshold"
                defaultValue={COMMERCE.freeDeliveryThreshold}
              />
            </Field>

            <Field
              id="delivery-fee"
              label="Delivery charge"
              hint="Added to every order below the amount above."
            >
              <MoneyBox id="delivery-fee" defaultValue={COMMERCE.standardDeliveryFee} />
            </Field>

            <Field
              id="delivery-estimate"
              label="How long it usually takes"
              hint="Shown on the product page, the basket and the order confirmation."
            >
              <TextBox id="delivery-estimate" defaultValue={COMMERCE.deliveryEstimate} />
            </Field>

            <Field
              id="delivery-estimate-remote"
              label="Further-off areas"
              hint="Used for towns your courier reaches less often."
            >
              <TextBox
                id="delivery-estimate-remote"
                defaultValue={COMMERCE.deliveryEstimateRemote}
              />
            </Field>
          </div>

          <p className="mt-5 rounded-md border border-border bg-paper/60 p-4 text-[0.875rem] text-muted-foreground">
            <span className="font-medium text-foreground">In plain words:</span> a customer
            pays{" "}
            <span data-numeric className="font-medium text-foreground">
              {formatPKR(COMMERCE.standardDeliveryFee)}
            </span>{" "}
            for delivery, and nothing once their basket reaches{" "}
            <span data-numeric className="font-medium text-foreground">
              {formatPKR(COMMERCE.freeDeliveryThreshold)}
            </span>
            . Your shop shows them how much more to add to get there.
          </p>
        </AdminCard>

        {/* ---------------- returns ---------------- */}
        <AdminCard
          title="Returns"
          description="How long a customer has to change their mind after their order arrives."
        >
          <div className="max-w-[18rem]">
            <Field
              id="return-window"
              label="Return window"
              hint="Counted from the day the order is delivered."
            >
              <div className="flex items-center gap-3">
                <NumberBox
                  id="return-window"
                  defaultValue={COMMERCE.returnWindowDays}
                  className="max-w-[7rem]"
                />
                <span className="text-[0.9375rem] text-muted-foreground">days</span>
              </div>
            </Field>
          </div>

          <p className="mt-5 rounded-md border border-border bg-paper/60 p-4 text-[0.875rem] text-muted-foreground">
            <span className="font-medium text-foreground">In plain words:</span> a customer
            has{" "}
            <span data-numeric className="font-medium text-foreground">
              {COMMERCE.returnWindowDays} days
            </span>{" "}
            from the day their order arrives to ask to send something back. This number is
            printed on your delivery and returns page, so shortening it later will look like
            a change of rules to anyone who read it.
          </p>
        </AdminCard>

        {/* ---------------- whatsapp ---------------- */}
        <AdminCard
          title="WhatsApp"
          description="The fastest way most of your customers will want to reach you."
          actions={
            <span
              className={
                whatsappIsOn
                  ? "inline-flex items-center gap-1.5 rounded-md border border-sage-deep/40 bg-sage/20 px-2.5 py-1 text-[0.75rem] font-medium text-sage-deep"
                  : "inline-flex items-center gap-1.5 rounded-md border border-border bg-paper-sunk px-2.5 py-1 text-[0.75rem] font-medium text-muted-foreground"
              }
            >
              {whatsappIsOn ? (
                <CircleCheck className="size-3.5" aria-hidden="true" />
              ) : (
                <MessageCircle className="size-3.5" aria-hidden="true" />
              )}
              {whatsappIsOn ? "Switched on" : "Switched off — no number yet"}
            </span>
          }
        >
          <div className="rounded-md border border-dashed border-border bg-paper/60 p-4">
            <p className="max-w-[64ch] text-[0.875rem] text-muted-foreground">
              <span className="font-medium text-foreground">
                One number switches on every WhatsApp button in your shop.
              </span>{" "}
              Right now they all show as &ldquo;not connected&rdquo; and cannot be tapped,
              because a button that opens an empty chat is worse than no button. The moment
              a number is here, buttons appear on the contact page, the delivery and returns
              page, the order tracking page, the basket, the order confirmation, on every
              product, and as the small floating button that follows a customer around the
              shop.
            </p>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <Field
              id="whatsapp-phone"
              label="WhatsApp number"
              hint="The number that receives the messages. Write it the way you save numbers in your phone, for example 0301 2345678."
            >
              <TextBox
                id="whatsapp-phone"
                type="tel"
                inputMode="tel"
                numeric
                placeholder="0301 2345678"
                defaultValue={CONTACT.whatsapp.phone}
              />
            </Field>

            <Field
              id="whatsapp-display"
              label="How the number is shown"
              hint="What a customer reads on the contact page."
            >
              <TextBox id="whatsapp-display" defaultValue={CONTACT.whatsapp.displayPhone} />
            </Field>

            <div className="md:col-span-2">
              <Field
                id="whatsapp-message"
                label="The message that is typed for them"
                hint="Already written in the chat box when a customer taps the button, so they only have to press send."
              >
                <TextArea
                  id="whatsapp-message"
                  defaultValue={CONTACT.whatsapp.defaultMessage}
                  rows={2}
                />
              </Field>
            </div>
          </div>
        </AdminCard>

        {/* ---------------- payment ---------------- */}
        <AdminCard
          title="Ways to pay"
          description="What a customer can choose at checkout. The ones marked coming soon are not offered to anybody yet."
        >
          <PaymentTable />
        </AdminCard>
      </div>

      <SaveBar />
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */
/* The one honest statement, at the top                                */
/* ------------------------------------------------------------------ */

function NothingSavesYet() {
  return (
    <div className="rounded-lg border border-dashed border-mango-deep/40 bg-mango/10 p-5">
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-mango-deep" aria-hidden="true" />
        <div>
          <h2 className="text-[0.9375rem] font-semibold">Nothing on this page saves yet</h2>
          <p className="mt-1.5 max-w-[64ch] text-[0.875rem] text-muted-foreground">
            Every box below is filled in with what your shop is actually using today, so
            this is a true picture. You can type in the boxes to see how it will feel, but
            when you leave this page your typing is forgotten. Saving switches on with the
            same update that makes your products and orders stay saved — until then, tell us
            what you want changed and it will be set for you.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form furniture                                                      */
/* ------------------------------------------------------------------ */

const BOX =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-[0.9375rem] outline-none focus-visible:border-ring";

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[0.8125rem] font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-[0.8125rem] text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="mt-2">{children}</div>
    </div>
  );
}

function TextBox({
  id,
  numeric,
  className,
  ...rest
}: React.ComponentProps<"input"> & { id: string; numeric?: boolean }) {
  return (
    <input
      id={id}
      type="text"
      aria-describedby={`${id}-hint`}
      data-numeric={numeric ? "" : undefined}
      className={className ? `${BOX} ${className}` : BOX}
      {...rest}
    />
  );
}

function NumberBox({
  id,
  className,
  ...rest
}: React.ComponentProps<"input"> & { id: string }) {
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      data-numeric=""
      aria-describedby={`${id}-hint`}
      className={className ? `${BOX} ${className}` : BOX}
      {...rest}
    />
  );
}

/** Money boxes carry the rupee mark outside the box, so nobody types it in. */
function MoneyBox({ id, ...rest }: React.ComponentProps<"input"> & { id: string }) {
  return (
    <div className="flex h-11 items-center rounded-md border border-input bg-white focus-within:border-ring">
      <span className="pl-3 text-[0.9375rem] text-muted-foreground" aria-hidden="true">
        {COMMERCE.currencySymbol}
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        data-numeric=""
        aria-describedby={`${id}-hint`}
        className="h-full w-full bg-transparent px-2 text-[0.9375rem] outline-none"
        {...rest}
      />
    </div>
  );
}

function TextArea({
  id,
  ...rest
}: React.ComponentProps<"textarea"> & { id: string }) {
  return (
    <textarea
      id={id}
      aria-describedby={`${id}-hint`}
      className="w-full rounded-md border border-input bg-white px-3 py-2.5 text-[0.9375rem] outline-none focus-visible:border-ring"
      {...rest}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Payment methods                                                     */
/* ------------------------------------------------------------------ */

function PaymentTable() {
  const th =
    "py-2 text-[0.6875rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase";

  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">
        The ways customers can pay for an order, and whether each one is working today.
      </caption>
      <thead className="hidden md:table-header-group">
        <tr className="border-b border-border">
          <th scope="col" className={`${th} pr-3`}>
            Way to pay
          </th>
          <th scope="col" className={`${th} pr-3`}>
            What the customer is told
          </th>
          <th scope="col" className={`${th} pl-3 text-right`}>
            Right now
          </th>
        </tr>
      </thead>
      {/* Rows become stacked cards under md, so the page never scrolls sideways
          on the phone the owner actually uses. */}
      <tbody className="block md:table-row-group">
        {PAYMENT_METHODS.map((method) => {
          const live = method.status === "live";
          return (
            <tr
              key={method.id}
              className="block border-b border-border py-3 last:border-0 md:table-row md:py-0"
            >
              <td className="block pr-3 text-[0.9375rem] font-medium md:table-cell md:py-3 md:align-top">
                {method.label}
              </td>
              <td className="block pr-3 text-[0.875rem] text-muted-foreground md:table-cell md:py-3 md:align-top">
                {live
                  ? method.blurb
                  : "Not offered at checkout — customers do not see this option."}
              </td>
              <td className="mt-2 block md:mt-0 md:table-cell md:py-3 md:pl-3 md:text-right md:align-top">
                {live ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-sage-deep/40 bg-sage/20 px-2.5 py-1 text-[0.75rem] font-medium text-sage-deep">
                    <CircleCheck className="size-3.5" aria-hidden="true" />
                    Working
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-paper-sunk px-2.5 py-1 text-[0.75rem] font-medium text-muted-foreground">
                    <Clock className="size-3.5" aria-hidden="true" />
                    Coming soon
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ------------------------------------------------------------------ */
/* Save                                                                */
/* ------------------------------------------------------------------ */

/**
 * Off on purpose. A Save button that took the owner's typing and quietly
 * dropped it would be worse than no button — so it stays off, and stands where
 * the working one will stand.
 */
function SaveBar() {
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-white p-5">
      <button
        type="button"
        disabled
        aria-describedby="save-note"
        title="Saving starts working when your shop gets its database."
        className="flex h-11 items-center justify-center gap-2 rounded-md bg-ink px-6 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase opacity-45"
      >
        <Save className="size-4" aria-hidden="true" />
        Save changes
        <Lock className="size-3.5" aria-hidden="true" />
      </button>
      <p id="save-note" className="text-[0.8125rem] text-muted-foreground">
        Switched off for now — see the note at the top of this page.
      </p>
    </div>
  );
}
