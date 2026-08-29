import type { Metadata } from "next";
import Link from "next/link";
import { ArticlePage } from "@/components/storefront/article-page";
import { WhatsAppButton } from "@/components/storefront/whatsapp-cta";
import { COMMERCE } from "@/lib/site";
import { formatPKR } from "@/lib/format";

export const metadata: Metadata = {
  title: "Delivery & returns",
  description:
    "Cash on delivery across Pakistan, free over Rs. 4,500, and a 7-day return window.",
  alternates: { canonical: "/delivery-returns" },
};

export default function DeliveryReturnsPage() {
  return (
    <ArticlePage
      eyebrow="Delivery & returns"
      title="How it gets to you, and back."
      lede="Plain terms. If anything here is unclear, message us and we will explain it rather than point at a clause."
      updated="August 2026"
      aside={
        <div className="space-y-4">
          <dl className="rounded-lg border border-border bg-paper/50 p-6">
            <div className="border-b border-border pb-4">
              <dt className="t-index text-muted-foreground">Free delivery over</dt>
              <dd className="t-h3 mt-1.5 text-[1.25rem]" data-numeric>
                {formatPKR(COMMERCE.freeDeliveryThreshold)}
              </dd>
            </div>
            <div className="border-b border-border py-4">
              <dt className="t-index text-muted-foreground">Otherwise</dt>
              <dd className="t-h3 mt-1.5 text-[1.25rem]" data-numeric>
                {formatPKR(COMMERCE.standardDeliveryFee)}
              </dd>
            </div>
            <div className="pt-4">
              <dt className="t-index text-muted-foreground">Return window</dt>
              <dd className="t-h3 mt-1.5 text-[1.25rem]">
                {COMMERCE.returnWindowDays} days
              </dd>
            </div>
          </dl>
          <div className="rounded-lg border border-border p-6">
            <p className="t-meta">Need to start a return?</p>
            <div className="mt-3">
              <WhatsAppButton
                variant="block"
                message="Hi! I would like to start a return."
              >
                Start a return
              </WhatsAppButton>
            </div>
          </div>
        </div>
      }
    >
      <h2>Delivery</h2>
      <p>
        Everything ships from Rawalpindi by courier. We call to confirm your order before it
        is dispatched, so keep the mobile number you ordered with switched on.
      </p>
      <ul>
        <li>
          <strong>Major cities</strong> — {COMMERCE.deliveryEstimate} from confirmation.
          Rawalpindi, Islamabad, Lahore, Karachi, Faisalabad, Multan, Peshawar, Hyderabad.
        </li>
        <li>
          <strong>Everywhere else</strong> — {COMMERCE.deliveryEstimateRemote}, depending
          on the courier network in your area.
        </li>
        <li>
          <strong>Cost</strong> — free over {formatPKR(COMMERCE.freeDeliveryThreshold)},
          otherwise {formatPKR(COMMERCE.standardDeliveryFee)} flat.
        </li>
      </ul>

      <h2>Paying</h2>
      <p>
        Cash on delivery is available across Pakistan — have the exact amount ready for the
        rider where possible. Bank transfer is also available; details come with your
        confirmation, and we dispatch once the receipt reaches us.
      </p>
      <p>
        Card, JazzCash and Easypaisa are planned. They will appear at checkout when they
        are connected, and not before.
      </p>

      <h2>Returns</h2>
      <p>
        You have {COMMERCE.returnWindowDays} days from delivery to return a piece that is
        unused and still has its tags. Message us first — we arrange the pickup rather than
        making you find a courier.
      </p>
      <ul>
        <li>Unused, with tags, in a condition we could sell again.</li>
        <li>Return delivery is on us when the fault is ours.</li>
        <li>
          Change-of-mind returns are deducted {formatPKR(COMMERCE.standardDeliveryFee)} for
          the pickup.
        </li>
        <li>
          Refunds go back the way you paid, within five working days of the piece reaching
          us.
        </li>
      </ul>

      <h3>What we cannot take back</h3>
      <ul>
        <li>Anything used, washed or with the tags removed.</li>
        <li>Bottles and lunch boxes that have been used for food or drink, for hygiene reasons.</li>
        <li>Pieces damaged after delivery rather than in transit.</li>
      </ul>

      <h2>Damaged or wrong item</h2>
      <p>
        Send a photo with your order number within 48 hours of delivery and we replace it
        at our cost. You do not pay to return anything that arrived faulty or that we sent
        by mistake.
      </p>

      <h2>Exchanges</h2>
      <p>
        Swapping a colour or size is a return plus a new order, handled together so you are
        only charged delivery once. Stock permitting, we hold the replacement while the
        first piece travels back.
      </p>

      <hr />

      <p>
        Anything unclear? <Link href="/contact">Contact us</Link> — a person will answer.
      </p>
    </ArticlePage>
  );
}
