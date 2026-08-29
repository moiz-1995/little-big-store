import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArticlePage } from "@/components/storefront/article-page";
import { MaskReveal, Reveal } from "@/components/motion/primitives";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Our story",
  description:
    "LITTLE / BIG started with a school bag, a lunch box and a bottle that turned out to be far better than they had any right to be.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <ArticlePage
        eyebrow="Our story"
        title="It started with a school list."
        lede="A parent went looking for a backpack, a lunch box and a water bottle. What arrived was better than it needed to be — and that raised an awkward question."
        aside={
          <div className="rounded-lg border border-border bg-paper/50 p-6">
            <p className="t-eyebrow text-muted-foreground">The idea, in one line</p>
            <p className="t-h3 mt-3 text-[1.125rem] leading-snug">
              Good design should belong to everyday life.
            </p>
            <p className="t-meta mt-4">
              Not just to the things you save up for.
            </p>
            <Link
              href="/shop"
              className="btn-tactile mt-6 flex h-11 items-center justify-center rounded-md bg-ink text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
            >
              See what we make
            </Link>
          </div>
        }
      >
        <p>
          The bag was well cut. The straps were padded properly rather than
          decoratively. The lunch box actually sealed, and the bottle did not sweat into
          the books next to it. None of it was expensive.
        </p>

        <p>
          Which raises the awkward question: why is the everyday version of almost
          everything a choice between something that looks cheap and something that costs
          three times what it should because of the name printed on it?
        </p>

        <h2>Two extremes, and the gap between them</h2>
        <p>
          At one end there is the market stall bag that frays by November. At the other,
          the imported label with a markup that has nothing to do with how it was made.
          Most families in Pakistan are choosing between those two, twice a year, for
          every child and every commute.
        </p>
        <p>
          LITTLE / BIG sits in the gap. We look for products that are genuinely well
          made, we are careful about where they come from, and we price them so that
          buying the good one is not a luxury decision.
        </p>

        <h2>Why the name</h2>
        <p>
          The same household has two very different mornings in it. One person leaves at
          seven with a lunch box in their bag; another leaves at eight with a laptop. The
          bags are different sizes and the days are different shapes, but the standard
          should not change between them.
        </p>
        <p>
          So the range is split in two. <strong>LITTLE</strong> is school — preschool
          through secondary. <strong>BIG</strong> is work, commuting and travel. Same
          design system, same standard, different scale.
        </p>

        <h2>What we will not do</h2>
        <ul>
          <li>
            Claim things we have not verified. If a bottle is not tested for a standard,
            we do not print the standard on it.
          </li>
          <li>
            Invent reviews. When customer reviews appear on this site, they will be from
            people who actually received an order.
          </li>
          <li>
            Price by pretending. Our compare-at prices are what the piece has genuinely
            been sold at, not an inflated number to make a discount look bigger.
          </li>
        </ul>

        <h2>Where we are now</h2>
        <p>
          Early. We are a small operation shipping from Rawalpindi, taking cash on delivery
          across Pakistan, and answering messages ourselves. The product photography on
          this site is studio renders while we shoot the first production run — the
          measurements beside each piece are the real ones.
        </p>
        <p>
          If something we sell you does not hold up, tell us. That is the fastest way for
          a new brand to find out what it got wrong.
        </p>
      </ArticlePage>

      {/* two worlds, one standard */}
      <section className="shell pb-24" aria-label="The two worlds">
        <div className="grid gap-6 md:grid-cols-2">
          {[
            {
              world: "little" as const,
              title: "Little",
              line: "School bags, lunch boxes, bottles and cases for preschool through secondary.",
              image: "/scenes/first-bell.webp",
              href: "/shop/little-carry",
            },
            {
              world: "big" as const,
              title: "Big",
              line: "Laptop packs, office bags, slings and travel gear for the working day.",
              image: "/scenes/last-meeting.webp",
              href: "/shop/big-carry",
            },
          ].map((p, i) => (
            <Reveal key={p.world} delay={i * 0.08}>
              <Link href={p.href} data-world={p.world} className="group/w block">
                <MaskReveal className="rounded-lg">
                  <div className="relative aspect-4/3 overflow-hidden rounded-lg">
                    <Image
                      src={p.image}
                      alt={`${p.title} — ${SITE.descriptor}`}
                      fill
                      sizes="(min-width:768px) 45vw, 92vw"
                      className="object-cover transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/w:scale-[1.05]"
                    />
                  </div>
                </MaskReveal>
                <h2 className="t-h2 mt-5 text-[1.75rem] text-world">{p.title}</h2>
                <p className="t-meta mt-2 max-w-[42ch]">{p.line}</p>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
