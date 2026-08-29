import type { Metadata } from "next";
import { ArticlePage } from "@/components/storefront/article-page";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { COMMERCE, SITE } from "@/lib/site";
import { formatPKR } from "@/lib/format";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Delivery, payment, returns and sizing questions, answered.",
  alternates: { canonical: "/faq" },
};

const GROUPS = [
  {
    heading: "Ordering & payment",
    items: [
      {
        q: "How do I pay?",
        a: "Cash on delivery anywhere in Pakistan, or bank transfer before dispatch. Card, JazzCash and Easypaisa are planned but not connected yet — you will see them appear at checkout when they are live.",
      },
      {
        q: "Do I need an account?",
        a: "No. Checkout takes a name, a mobile number and an address. Nothing else is required.",
      },
      {
        q: "Can I change or cancel my order?",
        a: "Yes, any time before it ships. Message us with your order number and we will sort it out.",
      },
      {
        q: "Do you take card payments?",
        a: "Not yet. Until cards are connected, cash on delivery and bank transfer are the two ways to pay.",
      },
    ],
  },
  {
    heading: "Delivery",
    items: [
      {
        q: "How long does delivery take?",
        a: `${COMMERCE.deliveryEstimate} to major cities and ${COMMERCE.deliveryEstimateRemote} elsewhere. We call to confirm before anything ships.`,
      },
      {
        q: "How much is delivery?",
        a: `Free over ${formatPKR(COMMERCE.freeDeliveryThreshold)}. Below that it is ${formatPKR(COMMERCE.standardDeliveryFee)} flat, anywhere in the country.`,
      },
      {
        q: "Do you deliver everywhere in Pakistan?",
        a: "Yes, by courier from Rawalpindi. Remote areas take a few days longer.",
      },
    ],
  },
  {
    heading: "Returns",
    items: [
      {
        q: "What is the return window?",
        a: `${COMMERCE.returnWindowDays} days from delivery, unused and with tags attached. We arrange the pickup.`,
      },
      {
        q: "What if it arrives damaged?",
        a: "Send a photo with your order number and we replace it. You do not pay return shipping for anything that arrived faulty.",
      },
      {
        q: "Can I exchange for a different colour?",
        a: "Yes, within the return window and subject to stock. Message us before sending anything back.",
      },
    ],
  },
  {
    heading: "Products",
    items: [
      {
        q: "Are the product photos real?",
        a: "The measurements are. The images are studio renders while we photograph the first production run — colours may shift slightly against the final pieces, and we will swap them for photographs as soon as we have them.",
      },
      {
        q: "How do I know it will fit my laptop?",
        a: "Every laptop bag lists the maximum size it takes, and every piece lists its internal dimensions in centimetres. Compare them in The Carry Index on the home page.",
      },
      {
        q: "Is the insulation tested?",
        a: "The insulated pieces list how long they hold temperature in normal use. We do not print certification claims we cannot evidence.",
      },
      {
        q: "Which bag for a six-year-old?",
        a: "Sprout at 10 litres for preschool, Playground at 14 litres for the early school years, Orbit at 18 litres once the books start. Each product page lists a suggested age.",
      },
    ],
  },
];

export default function FaqPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: GROUPS.flatMap((g) =>
      g.items.map((i) => ({
        "@type": "Question",
        name: i.q,
        acceptedAnswer: { "@type": "Answer", text: i.a },
      }))
    ),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ArticlePage
        eyebrow="FAQ"
        title="Questions, answered plainly."
        lede={`Everything people usually ask before ordering from ${SITE.name}.`}
      >
        {GROUPS.map((group) => (
          <section key={group.heading}>
            <h2>{group.heading}</h2>
            <Accordion type="multiple" className="mt-2 w-full">
              {group.items.map((item) => (
                <AccordionItem key={item.q} value={item.q}>
                  <AccordionTrigger className="text-left text-[1rem]">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent>
                    <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">
                      {item.a}
                    </p>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        ))}
      </ArticlePage>
    </>
  );
}
