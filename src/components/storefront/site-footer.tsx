import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Monogram, WordmarkStacked } from "@/components/brand/logo";
import { SITE, COMMERCE, CONTACT, MAKER } from "@/lib/site";
import { formatPKR } from "@/lib/format";
import { EmailSignup } from "./email-signup";

const COLUMNS = [
  {
    title: "Little",
    links: [
      ["School backpacks", "/shop?category=school-backpacks"],
      ["Preschool backpacks", "/shop?category=preschool-backpacks"],
      ["Lunch boxes", "/shop?category=insulated-lunch-boxes"],
      ["Water bottles", "/shop?category=kids-bottles"],
      ["Matching sets", "/shop/bundles"],
    ],
  },
  {
    title: "Big",
    links: [
      ["Laptop backpacks", "/shop?category=laptop-backpacks"],
      ["Laptop bags", "/shop?category=laptop-bags"],
      ["Travel backpacks", "/shop?category=travel-backpacks"],
      ["Duffle bags", "/shop?category=duffle-bags"],
      ["Bottles", "/shop?category=bottles"],
    ],
  },
  {
    title: "Help",
    links: [
      ["Track an order", "/track"],
      ["Delivery & returns", "/delivery-returns"],
      ["FAQ", "/faq"],
      ["Contact", "/contact"],
      ["Wishlist", "/wishlist"],
    ],
  },
  {
    title: "Company",
    links: [
      ["Our story", "/about"],
      ["Shop all", "/shop"],
      ["Bundles", "/shop/bundles"],
      ["Privacy", "/privacy"],
      ["Terms", "/terms"],
    ],
  },
];

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="surface-ink grain relative mt-24 overflow-hidden">
      {/* signup band */}
      <div className="relative border-b border-[#f2efe9]/12">
        <div className="shell grid gap-10 py-16 md:grid-cols-12 md:py-20">
          <div className="md:col-span-6">
            <h2 className="t-h2 max-w-[14ch] text-[#f2efe9]">Get the next drop first.</h2>
            <p className="t-lede mt-4 max-w-[46ch] text-[#f2efe9]/60">
              One email when something new lands. No weekly newsletter, no countdown timers.
            </p>
          </div>
          <div className="md:col-span-6 md:pt-3">
            <EmailSignup />
          </div>
        </div>
      </div>

      {/* link columns */}
      <div className="shell grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-4">
          <WordmarkStacked className="text-[2.75rem] text-[#f2efe9]" />
          <p className="t-index mt-5 text-[#f2efe9]/45">{SITE.descriptor}</p>
          <p className="t-lede mt-5 max-w-[34ch] text-[0.9375rem] text-[#f2efe9]/60">
            {SITE.tagline}
          </p>

          <dl className="mt-8 space-y-2.5 text-[0.875rem] text-[#f2efe9]/60">
            <div className="flex gap-2">
              <dt className="t-index shrink-0 pt-0.5 text-[#f2efe9]/40">Email</dt>
              <dd>
                <a href={`mailto:${CONTACT.email}`} className="underline-offset-4 hover:underline">
                  {CONTACT.email}
                </a>
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="t-index shrink-0 pt-0.5 text-[#f2efe9]/40">Hours</dt>
              <dd>{CONTACT.supportHours}</dd>
            </div>
          </dl>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:col-span-8 md:grid-cols-4">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="t-index text-[#f2efe9]/45">{col.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map(([label, href]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="text-[0.875rem] text-[#f2efe9]/72 underline-offset-4 transition-colors hover:text-[#f2efe9] hover:underline"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* delivery facts strip */}
      <div className="shell">
        <ul className="grid gap-px overflow-hidden rounded-md bg-[#f2efe9]/10 sm:grid-cols-3">
          {[
            ["Cash on delivery", "Pay the rider when it arrives."],
            ["Free delivery", `On orders over ${formatPKR(COMMERCE.freeDeliveryThreshold)}.`],
            ["Returns", `${COMMERCE.returnWindowDays} days, unused, with tags.`],
          ].map(([title, line]) => (
            <li key={title} className="bg-ink px-5 py-5">
              <p className="t-index text-[#f2efe9]">{title}</p>
              <p className="mt-1.5 text-[0.8125rem] text-[#f2efe9]/55">{line}</p>
            </li>
          ))}
        </ul>
      </div>

      {/* baseline */}
      <div className="shell mt-12 flex flex-col gap-4 border-t border-[#f2efe9]/12 py-7 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Monogram className="h-4 w-4 text-[#f2efe9]/60" title="" />
          <p className="t-index text-[#f2efe9]/40">
            © {year} {SITE.name}
          </p>
          <span aria-hidden="true" className="text-[#f2efe9]/20">·</span>
          <p className="t-index text-[#f2efe9]/40">
            Made with{" "}
            <span className="lb-heart inline-block text-coral" aria-label="love" role="img">
              ♥
            </span>{" "}
            by {MAKER.name}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/privacy" className="t-index text-[#f2efe9]/40 hover:text-[#f2efe9]/70">
            Privacy
          </Link>
          <Link href="/terms" className="t-index text-[#f2efe9]/40 hover:text-[#f2efe9]/70">
            Terms
          </Link>
          <Link
            href="/admin"
            className="t-index inline-flex items-center gap-1 text-[#f2efe9]/40 hover:text-[#f2efe9]/70"
          >
            Store admin
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </footer>
  );
}
