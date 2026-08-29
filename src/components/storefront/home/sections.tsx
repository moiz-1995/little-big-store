import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Eyebrow, DemoChip, IndexStrip } from "../bits";
import { MaskReveal, Marquee, Parallax, Reveal, SplitLines } from "@/components/motion/primitives";
import type { Product } from "@/lib/domain/types";
import { imageForColor } from "../product-media";

/* ================================================================== */
/* Editorial story — overlapping parallax panels                       */
/* ================================================================== */

export function EditorialStory({
  littleScene,
  bigScene,
}: {
  littleScene: { src: string; alt: string };
  bigScene: { src: string; alt: string };
}) {
  return (
    <section className="shell py-20 md:py-32" aria-labelledby="story-title">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-5 lg:sticky lg:top-32 lg:self-start">
          <Eyebrow>One brand, two timetables</Eyebrow>
          <h2 id="story-title" className="t-h1 mt-5">
            <SplitLines
              lines={["From first bell", "to last meeting."]}
              lineClassName="pb-[0.06em]"
            />
          </h2>
          <p className="t-lede mt-7 max-w-[40ch]">
            The same morning, twice over. A bag leaves the house at seven with a lunch box
            in it, and another leaves at eight with a laptop. We build both, to the same
            standard, on the same day.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/about"
              className="inline-flex items-center gap-2 text-[0.875rem] font-medium underline-offset-4 hover:underline"
            >
              Read our story
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="grid grid-cols-2 gap-4 md:gap-6">
            <Parallax distance={26} className="pt-0">
              <MaskReveal className="rounded-md">
                <div className="relative aspect-3/4 overflow-hidden rounded-md">
                  <Image
                    src={littleScene.src}
                    alt={littleScene.alt}
                    fill
                    sizes="(min-width:1024px) 26vw, 45vw"
                    className="object-cover"
                  />
                </div>
              </MaskReveal>
              <p className="t-index mt-3 text-muted-foreground">07:10 — School run</p>
            </Parallax>

            <Parallax distance={-26} className="pt-14 md:pt-24">
              <MaskReveal className="rounded-md" delay={0.12}>
                <div className="relative aspect-3/4 overflow-hidden rounded-md">
                  <Image
                    src={bigScene.src}
                    alt={bigScene.alt}
                    fill
                    sizes="(min-width:1024px) 26vw, 45vw"
                    className="object-cover"
                  />
                </div>
              </MaskReveal>
              <p className="t-index mt-3 text-muted-foreground">08:25 — Commute</p>
            </Parallax>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Bundle feature — one large offset composition                       */
/* ================================================================== */

export function BundleFeature({ product }: { product: Product }) {
  const img =
    imageForColor(product.images, product.variants[0]?.colorName, "front") ??
    product.images[0];
  const saving =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? product.compareAtPrice - product.price
      : 0;

  return (
    <section className="surface-ink grain relative overflow-hidden py-20 md:py-28" aria-labelledby="bundle-title">
      <div className="shell grid items-center gap-12 lg:grid-cols-12">
        <div className="lg:col-span-6 lg:col-start-1">
          <MaskReveal direction="left">
            <div className="relative aspect-4/5 max-h-[34rem] overflow-hidden rounded-lg ring-1 ring-[#f2efe9]/10">
              {img && (
                <Image
                  src={img.src}
                  alt={img.alt}
                  fill
                  sizes="(min-width:1024px) 46vw, 90vw"
                  className="object-cover"
                />
              )}
            </div>
          </MaskReveal>
        </div>

        <Reveal className="lg:col-span-5 lg:col-start-8">
          <Eyebrow className="text-mango">Sets</Eyebrow>
          <h2 id="bundle-title" className="t-h2 mt-4 max-w-[16ch] text-[#f2efe9]">
            Bag, bottle, box. One decision.
          </h2>
          <p className="t-lede mt-5 max-w-[42ch] text-[#f2efe9]/60">
            {product.shortDescription} The pieces are sized around each other, so the lunch
            box sits flat and the bottle stays in the side pocket.
          </p>

          <div className="mt-7 flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <span className="text-2xl font-medium text-[#f2efe9]" data-numeric>
              {formatPKR(product.price)}
            </span>
            {saving > 0 && (
              <span className="t-index rounded-sm bg-mango/20 px-2 py-1 text-mango">
                Save {formatPKR(saving)}
              </span>
            )}
          </div>

          <ul className="mt-6 space-y-2">
            {product.includedItems?.map((it) => (
              <li key={it} className="flex items-baseline gap-3 text-[0.9375rem] text-[#f2efe9]/72">
                <span className="t-index text-[#f2efe9]/35">—</span>
                {it}
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={`/products/${product.slug}`}
              className="btn-tactile inline-flex h-12 items-center gap-2 rounded-md bg-[#f2efe9] px-7 text-[0.6875rem] font-semibold tracking-[0.15em] text-ink uppercase hover:bg-white"
            >
              View the set
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/shop/bundles"
              className="btn-tactile inline-flex h-12 items-center rounded-md border border-[#f2efe9]/25 px-7 text-[0.6875rem] font-semibold tracking-[0.15em] text-[#f2efe9] uppercase hover:bg-[#f2efe9]/8"
            >
              All sets
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Manifesto — typography only, plus a measured marquee                */
/* ================================================================== */

export function Manifesto() {
  const words = [
    "Carry better",
    "Every day",
    "First bell",
    "Last meeting",
    "Good things go with you",
  ];

  return (
    <section className="py-20 md:py-28" aria-labelledby="manifesto-title">
      <div className="shell-tight text-center">
        <Eyebrow className="justify-center">Why we exist</Eyebrow>
        <h2 id="manifesto-title" className="t-h1 mt-6">
          <SplitLines
            lines={["Good design should", "belong to everyday life."]}
            lineClassName="pb-[0.06em]"
          />
        </h2>
        <Reveal delay={0.2}>
          <p className="t-lede mx-auto mt-8 max-w-[52ch]">
            Most everyday things ask you to pick a side: cheap and disposable, or expensive
            because of the name on it. We think a school bag and a work bag can both be
            well made, well considered and fairly priced. That is the whole idea.
          </p>
        </Reveal>
      </div>

      <div className="mt-16 border-y border-ink/10 py-5">
        <Marquee speed={44}>
          {words.map((w) => (
            <span key={w} className="flex items-center">
              <span className="t-h2 px-8 whitespace-nowrap opacity-[0.16]">{w}</span>
              <span className="size-1.5 rounded-full bg-ink/20" aria-hidden="true" />
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Trust — honest, because we have no reviews yet                      */
/* ================================================================== */

export function TrustRow() {
  const items = [
    { title: "Cash on delivery", body: "Pay the rider when your order reaches the door. No card needed." },
    { title: "Ships from Pindi", body: "2–4 working days to most cities, 4–7 further out." },
    { title: "7-day returns", body: "Unused, with tags. We arrange the pickup." },
    { title: "Talk to a person", body: "WhatsApp or email, Monday to Saturday." },
  ];

  return (
    <section className="shell py-16" aria-label="How ordering works">
      <ul className="grid gap-px overflow-hidden rounded-lg bg-border sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it, i) => (
          <li key={it.title} className="bg-[#f6f4f0] p-6">
            <Reveal delay={i * 0.06}>
              <p className="t-index text-muted-foreground/70" data-numeric>
                {String(i + 1).padStart(2, "0")}
              </p>
              <h3 className="t-h3 mt-3 text-[1.0625rem]">{it.title}</h3>
              <p className="t-meta mt-2">{it.body}</p>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Reviews.
 *
 * LITTLE / BIG has not shipped to a customer yet, so there are no reviews.
 * Rather than invent quotes, the section renders the real state and says what
 * will fill it. Phase 2 replaces this with the `reviews` table.
 */
export function ReviewsPlaceholder() {
  return (
    <section className="shell pb-20 md:pb-28" aria-labelledby="reviews-title">
      <div className="rounded-lg border border-dashed border-ink/20 bg-paper/50 px-6 py-12 text-center md:px-12">
        <DemoChip className="mx-auto">Awaiting first orders</DemoChip>
        <h2 id="reviews-title" className="t-h3 mt-5 text-[1.25rem]">
          No reviews yet — and we are not going to write our own.
        </h2>
        <p className="t-meta mx-auto mt-3 max-w-[52ch]">
          Customer reviews will appear here once real orders have been delivered. Until
          then this space stays empty on purpose.
        </p>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Section heading used by product rails                               */
/* ================================================================== */

export function SectionHead({
  eyebrow,
  title,
  href,
  linkLabel = "View all",
  className,
}: {
  eyebrow: string;
  title: string;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4 pb-8", className)}>
      <div>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="t-h2 mt-3">{title}</h2>
      </div>
      {href && (
        <Link
          href={href}
          className="inline-flex items-center gap-2 pb-1 text-[0.875rem] font-medium underline-offset-4 hover:underline"
        >
          {linkLabel}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export { IndexStrip };
