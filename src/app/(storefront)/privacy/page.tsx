import type { Metadata } from "next";
import Link from "next/link";
import { ArticlePage } from "@/components/storefront/article-page";
import { CONTACT, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What LITTLE / BIG collects, why, and how long it is kept.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <ArticlePage
      eyebrow="Privacy"
      title="What we collect, and why."
      lede="Short version: your name, number and address, so we can deliver an order. Nothing is sold to anyone."
      updated="August 2026"
    >
      <div className="rounded-lg border border-dashed border-border bg-paper/50 p-5">
        <p className="t-index text-muted-foreground">Preview notice</p>
        <p className="t-meta mt-2">
          {SITE.name} is a preview store. There is no live database and no payment
          processor connected, so orders placed here exist only in the browser and the
          server&apos;s memory. This policy describes how the store will operate at launch,
          and will be reviewed by a legal adviser before it does.
        </p>
      </div>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Order details</strong> — your name, mobile number, delivery address and,
          if you give one, an email address.
        </li>
        <li>
          <strong>Order notes</strong> — anything you type into the notes field.
        </li>
        <li>
          <strong>On your device only</strong> — your bag, wishlist and recently viewed
          list are stored in your own browser. They never reach us.
        </li>
      </ul>

      <h2>What we do not collect</h2>
      <ul>
        <li>Card or bank details. Cash on delivery means no card ever touches this site.</li>
        <li>Your date of birth, CNIC, or anything else a bag shop has no business knowing.</li>
        <li>Location beyond the delivery address you type in.</li>
      </ul>

      <h2>Why we hold it</h2>
      <p>
        To pack the right thing, deliver it to the right place, call you if something is
        unclear, and handle a return if you need one. That is the whole list.
      </p>

      <h2>Who else sees it</h2>
      <p>
        The courier gets your name, address and mobile number, because they cannot deliver
        without them. Nobody else. We do not sell, rent or share customer data for
        marketing.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Order records are kept for as long as we need them for accounting and returns.
        Marketing emails, if you opt in, stop the moment you unsubscribe.
      </p>

      <h2>Cookies</h2>
      <p>
        This site uses browser storage to remember your bag and wishlist between visits.
        That is a convenience for you, not tracking for us. If you clear your browser data,
        those lists disappear and nothing is lost on our side.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask what we hold about you, ask us to correct it, or ask us to delete it.
        Email <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> and we will action it.
      </p>

      <hr />

      <p>
        Questions about any of this? <Link href="/contact">Contact us</Link>.
      </p>
    </ArticlePage>
  );
}
