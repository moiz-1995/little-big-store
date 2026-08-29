import type { Metadata } from "next";
import Link from "next/link";
import { ArticlePage } from "@/components/storefront/article-page";
import { COMMERCE, CONTACT, SITE } from "@/lib/site";
import { formatPKR } from "@/lib/format";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms you are agreeing to when you order from LITTLE / BIG.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <ArticlePage
      eyebrow="Terms"
      title="The agreement, in plain words."
      lede="What you can expect from us, and what we expect from you."
      updated="August 2026"
    >
      <div className="rounded-lg border border-dashed border-border bg-paper/50 p-5">
        <p className="t-index text-muted-foreground">Preview notice</p>
        <p className="t-meta mt-2">
          {SITE.name} is a preview store and is not yet trading. These terms are a working
          draft describing how the shop is intended to operate, and will be reviewed by a
          legal adviser before launch. They are not legal advice.
        </p>
      </div>

      <h2>Who we are</h2>
      <p>
        {SITE.name} sells everyday carry goods online in Pakistan and ships from Rawalpindi.
        You can reach us at <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>.
      </p>

      <h2>Ordering</h2>
      <p>
        Placing an order is an offer to buy. The contract begins when we confirm your order
        — usually by phone or WhatsApp. Until then we may decline an order, for example if
        a piece has just sold out or an address is outside our courier network.
      </p>

      <h2>Prices</h2>
      <ul>
        <li>All prices are in Pakistani rupees and include any applicable tax.</li>
        <li>
          Delivery is free over {formatPKR(COMMERCE.freeDeliveryThreshold)} and{" "}
          {formatPKR(COMMERCE.standardDeliveryFee)} below that.
        </li>
        <li>
          A compare-at price shown next to a product is a price that product has genuinely
          been sold at. We do not inflate one to make a discount look larger.
        </li>
        <li>
          If a price is listed in obvious error, we will tell you before charging anything
          and you can cancel.
        </li>
      </ul>

      <h2>Payment</h2>
      <p>
        Cash on delivery and bank transfer. For cash on delivery, payment is due to the
        rider on receipt. For bank transfer, we dispatch once the transfer is confirmed.
      </p>

      <h2>Delivery</h2>
      <p>
        Delivery estimates are estimates, not guarantees — couriers, weather and public
        holidays all interfere. Risk passes to you when the order is delivered to the
        address you gave.
      </p>

      <h2>Returns</h2>
      <p>
        You have {COMMERCE.returnWindowDays} days from delivery to return an unused piece
        with tags attached. Full details are on the{" "}
        <Link href="/delivery-returns">delivery and returns</Link> page, and those terms
        form part of this agreement.
      </p>

      <h2>Product information</h2>
      <p>
        We describe every piece as accurately as we can and publish real measurements. We
        do not make certification, safety or performance claims we cannot evidence.
      </p>
      <p>
        Product images are currently studio renders while the first production run is
        photographed. Colours may differ slightly from the finished pieces, and screens
        vary. If what arrives is not what you expected, the return window covers it.
      </p>

      <h2>Using this site</h2>
      <ul>
        <li>Do not attempt to disrupt the site or access data that is not yours.</li>
        <li>
          The brand name, wordmark, photography and written content on this site belong to
          us.
        </li>
        <li>Do not resell our products as your own brand.</li>
      </ul>

      <h2>Liability</h2>
      <p>
        We are responsible for the goods we sell being as described and fit for ordinary
        use. We are not responsible for indirect losses — a missed flight because a courier
        was late, for example. Nothing here limits rights you have under Pakistani consumer
        law.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. The version that applies to your order is the one
        published when you placed it.
      </p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of Pakistan.</p>

      <hr />

      <p>
        Anything you want explained? <Link href="/contact">Ask us</Link> — we would rather
        you understood the terms than agreed to them blindly.
      </p>
    </ArticlePage>
  );
}
