import type { Metadata } from "next";
import Link from "next/link";
import { Mail, Clock, MapPin } from "lucide-react";
import { ArticlePage } from "@/components/storefront/article-page";
import { WhatsAppButton } from "@/components/storefront/whatsapp-cta";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Message LITTLE / BIG about an order, a product or a bulk enquiry.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <ArticlePage
      eyebrow="Contact"
      title="Talk to a person."
      lede="Messages are answered by the people who pack the orders, not a ticketing system."
      aside={
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-paper/50 p-6">
            <p className="t-eyebrow text-muted-foreground">Fastest</p>
            <p className="t-meta mt-3">
              WhatsApp, for anything about an order in progress.
            </p>
            <div className="mt-4">
              <WhatsAppButton variant="block" />
            </div>
          </div>

          <ul className="space-y-4 rounded-lg border border-border p-6">
            <li className="flex gap-3">
              <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="t-index text-muted-foreground">Email</p>
                <a
                  href={`mailto:${CONTACT.email}`}
                  className="text-[0.875rem] underline-offset-4 hover:underline"
                >
                  {CONTACT.email}
                </a>
              </div>
            </li>
            <li className="flex gap-3">
              <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="t-index text-muted-foreground">Hours</p>
                <p className="text-[0.875rem]">{CONTACT.supportHours}</p>
              </div>
            </li>
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="t-index text-muted-foreground">Ships from</p>
                <div className="text-[0.875rem]">
                  {CONTACT.addressLines.map((l) => (
                    <span key={l} className="block">
                      {l}
                    </span>
                  ))}
                </div>
              </div>
            </li>
          </ul>
        </div>
      }
    >
      <h2>About an order</h2>
      <p>
        Have your order number ready — it looks like LB-1041 and is on your confirmation.
        You can also <Link href="/track">track it here</Link> without messaging anyone.
      </p>

      <h2>Before you buy</h2>
      <p>
        Ask us anything about size, capacity or what fits. Every product page lists real
        measurements, but if you are deciding between two pieces, tell us what you are
        carrying and we will say which one we would pick.
      </p>

      <h2>Schools and bulk orders</h2>
      <p>
        We can quote for class sets and staff orders. Email us with rough quantities and
        the date you need them by.
      </p>

      <h2>Something went wrong</h2>
      <p>
        If a piece arrived damaged or is not what you ordered, message us with a photo and
        your order number. We arrange the pickup — see{" "}
        <Link href="/delivery-returns">delivery and returns</Link>.
      </p>
    </ArticlePage>
  );
}
