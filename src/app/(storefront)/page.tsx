import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { repo } from "@/lib/repositories";
import { fitsLine, indexLine } from "@/lib/format";
import { SITE } from "@/lib/site";
import { AUDIENCES, HOUSEHOLD, LADDER } from "@/lib/domain/audience";
import { getAudience } from "@/lib/audience-cookie";
import { CATEGORY_BY_ID, CATEGORY_BY_SLUG } from "@/data/taxonomy";
import type { Product } from "@/lib/domain/types";

import { Hero, type HeroStage } from "@/components/storefront/home/hero";
import { TrueScale, type ScaleItem } from "@/components/storefront/home/true-scale";
import { WorldSplit, type WorldPanel } from "@/components/storefront/home/world-split";
import { CategoryRail, type RailItem } from "@/components/storefront/home/category-rail";
import { RangeStrip, type StripItem } from "@/components/storefront/home/range-strip";
import {
  BundleFeature,
  EditorialStory,
  Manifesto,
  ReviewsPlaceholder,
  SectionHead,
  TrustRow,
} from "@/components/storefront/home/sections";
import { ProductCard, ProductGrid } from "@/components/storefront/product-card";
import { imageForColor } from "@/components/storefront/product-media";
import { Reveal } from "@/components/motion/primitives";
import { Eyebrow } from "@/components/storefront/bits";

export const metadata: Metadata = {
  title: `${SITE.name} — ${SITE.descriptor}`,
  description: SITE.description,
  alternates: { canonical: "/" },
};

/**
 * The hero scale IS the audience system: the five life stages in capacity
 * order, then the two household roles. One definition drives the slider, the
 * header nav and every /for/[audience] page, so they cannot disagree.
 */
const SCALE_ORDER = [...LADDER, ...HOUSEHOLD];

function heroStage(a: (typeof SCALE_ORDER)[number], p: Product, count: number): HeroStage {
  const img = imageForColor(p.images, p.variants[0]?.colorName, "front")!;
  return {
    id: a.id,
    label: a.label,
    band: a.band,
    headline: a.headline,
    household: a.rung === null,
    accent: a.theme.accent,
    accentSoft: a.theme.accentSoft,
    slug: p.slug,
    name: p.name,
    image: img.src,
    alt: img.alt,
    litres: indexLine(p.specs, { max: 1 })[0] ?? "",
    fits: fitsLine(p.specs, p.kind),
    count,
  };
}

/** Only pieces with a real capacity and height can be drawn to scale. */
function scaleItem(p: Product): ScaleItem | null {
  const litres = p.specs.capacityLitres;
  const h = p.specs.dimensionsCm?.h;
  if (!litres || !h) return null;

  const img = imageForColor(p.images, p.variants[0]?.colorName, "front");
  if (!img) return null;

  return {
    slug: p.slug,
    name: p.name,
    label: CATEGORY_BY_ID.get(p.categoryId)?.name ?? p.name,
    litres,
    heightCm: h,
    fits: fitsLine(p.specs, p.kind),
    price: p.price,
    image: img.src,
    alt: img.alt,
    accent: p.world === "little" ? "#c2761c" : "#4d8ba7",
  };
}

export default async function HomePage() {
  const audience = await getAudience();

  const [stageData, scoped, allProducts, newDrops, littleAll, bigAll, bundle] =
    await Promise.all([
      // Every stop on the scale, with its hero piece and how much it holds.
      Promise.all(
        SCALE_ORDER.map(async (a) => {
          const [products, hero] = await Promise.all([
            repo.products.list({ audience: a.id }),
            repo.products.getBySlug(a.heroSlug),
          ]);
          return { a, hero, count: products.length };
        })
      ),
      audience
        ? repo.products.list({ audience: audience.id, sort: "featured" })
        : Promise.resolve(null),
      repo.products.list({ sort: "featured" }),
      repo.products.list({ sort: "newest", limit: 8 }),
      repo.products.list({ world: "little" }),
      repo.products.list({ world: "big" }),
      repo.products.getBySlug("first-bell-school-set"),
    ]);

  const stages: HeroStage[] = stageData
    .filter((s) => s.hero && s.hero.status === "published")
    .map((s) => heroStage(s.a, s.hero!, s.count));

  /**
   * The rail answers "where are the wallets?" with a picture rather than a
   * word. Each card borrows the front shot of the leading piece in that
   * category, so the rail restocks itself as the catalogue changes.
   */
  const railSource = scoped ?? allProducts;
  const railItems: RailItem[] = (() => {
    const byCat = new Map<string, Product[]>();
    for (const p of railSource) {
      const list = byCat.get(p.categoryId);
      if (list) list.push(p);
      else byCat.set(p.categoryId, [p]);
    }

    // The audience's curated order first, then anything else it has stock in.
    const curated = audience
      ? audience.categorySlugs
          .map((slug) => CATEGORY_BY_SLUG.get(slug)?.id)
          .filter((id): id is string => !!id && byCat.has(id))
      : [];
    const ordered = [...curated, ...[...byCat.keys()].filter((id) => !curated.includes(id))];

    return ordered.flatMap((catId) => {
      const cat = CATEGORY_BY_ID.get(catId);
      const list = byCat.get(catId);
      if (!cat || !list?.length) return [];
      const lead = list[0];
      const img = imageForColor(lead.images, lead.variants[0]?.colorName, "front");
      if (!img) return [];
      return [
        {
          slug: cat.slug,
          label: cat.name,
          sub: cat.blurb ?? (cat.world === "little" ? "Little" : "Big"),
          href: audience
            ? `/for/${audience.id}?category=${cat.slug}`
            : `/shop?category=${cat.slug}`,
          image: img.src,
          alt: `${cat.name} — ${lead.name}`,
          count: list.length,
        },
      ];
    });
  })();

  /**
   * The moving strip takes the whole catalogue. It uses the angled shot where
   * one exists: a three-quarter view shows silhouette, and silhouette is the
   * only thing legible on something travelling past at speed.
   */
  const stripItems: StripItem[] = allProducts.flatMap((p) => {
    const colour = p.variants[0]?.colorName;
    const img =
      imageForColor(p.images, colour, "angled") ?? imageForColor(p.images, colour, "front");
    if (!img) return [];
    return [
      {
        slug: p.slug,
        name: p.name,
        image: img.src,
        alt: `${p.name}, three-quarter view`,
        tone: img.tone ?? "#e2dfd8",
      },
    ];
  });

  // A product must not appear twice on one page: the shared-element morph is
  // keyed on the slug, and a duplicate name cancels the animation for both.
  const shown = new Set((scoped ?? []).map((p) => p.id));
  const freshDrops = newDrops.filter((p) => !shown.has(p.id)).slice(0, 8);

  // Smallest to largest, so the line-up itself reads as the brand argument.
  const scaleItems = allProducts
    .map(scaleItem)
    .filter((i): i is ScaleItem => i !== null)
    .sort((a, b) => a.heightCm - b.heightCm);

  const panels: [WorldPanel, WorldPanel] = [
    {
      world: "little",
      title: "Little",
      line: "Small bag. Serious school day.",
      count: littleAll.length,
      href: "/for/child",
      image: "/scenes/first-bell.webp",
      alt: "A school backpack in mango, lit against a warm backdrop",
      chips: ["Backpacks", "Lunch boxes", "Bottles", "Stationery"],
    },
    {
      world: "big",
      title: "Big",
      line: "Work bag. Without the work-bag energy.",
      count: bigAll.length,
      href: "/for/adult",
      image: "/scenes/last-meeting.webp",
      alt: "A laptop backpack in ink, lit against a cool backdrop",
      chips: ["Laptop packs", "Wallets", "Handbags", "Travel"],
    },
  ];


  return (
    <>
      {/* The scale is always here — it is the shop's control, not a widget. */}
      {stages.length > 0 && <Hero stages={stages} />}

      <TrustRow />

      {/* ---- the visual index: every category, as a thing you can see ---- */}
      <CategoryRail
        items={railItems}
        eyebrow={audience ? `Everything for ${audience.label}` : "Browse by need"}
        title={audience ? "Start with the shelf." : "What are you carrying?"}
      />

      {/* ---- the range, moving ---- */}
      <RangeStrip items={stripItems} />

      {/* ---- whoever is currently selected gets their shelf first ---- */}
      {audience && scoped && (
        <section className="shell py-16 md:py-20" aria-label={`Everything for ${audience.label}`}>
          <SectionHead
            eyebrow={`${scoped.length} ${scoped.length === 1 ? "piece" : "pieces"}`}
            title={`Everything for ${audience.label}`}
            href={`/for/${audience.id}`}
            linkLabel="Filter & sort"
          />


          <ProductGrid>
            {scoped.map((p, i) => (
              <Reveal key={p.id} delay={Math.min(i, 5) * 0.05}>
                <ProductCard product={p} eager={i < 4} />
              </Reveal>
            ))}
          </ProductGrid>
        </section>
      )}

      {/* ---- the second signature ---- */}
      <TrueScale items={scaleItems} />

      {!audience && <WorldSplit panels={panels} />}

      <section className="shell py-20 md:py-28" aria-label="New drop">
        <SectionHead eyebrow="Just landed" title="New drop" href="/shop" linkLabel="Shop everything" />
        <ProductGrid>
          {freshDrops.map((p, i) => (
            <Reveal key={p.id} delay={Math.min(i, 5) * 0.06}>
              <ProductCard product={p} eager={!audience && i < 4} />
            </Reveal>
          ))}
        </ProductGrid>
      </section>

      <EditorialStory
        littleScene={{ src: "/scenes/first-bell.webp", alt: "A child's backpack ready by the door" }}
        bigScene={{ src: "/scenes/work-commute.webp", alt: "A laptop bag packed for the commute" }}
      />

      {bundle && <BundleFeature product={bundle} />}

      <Manifesto />

      {/* ---- move along the scale ---- */}
      <section className="border-t border-border bg-[var(--paper)] py-16">
        <div className="shell">
          <Eyebrow>{audience ? "Also on the scale" : "Every stage"}</Eyebrow>
          <h2 className="t-h2 mt-3 max-w-[20ch]">Same standard, a different size.</h2>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {AUDIENCES.filter((x) => x.id !== audience?.id).map((x, i) => (
              <li key={x.id}>
                <Reveal delay={Math.min(i, 5) * 0.04}>
                  <Link
                    href={`/for/${x.id}`}
                    data-audience={x.id}
                    className="group/next flex items-center justify-between gap-4 rounded-lg border border-border bg-white px-5 py-4 transition-colors hover:border-world"
                  >
                    <span>
                      <span className="block text-[0.9375rem] font-medium">{x.label}</span>
                      <span className="t-index mt-1 block text-muted-foreground">{x.band}</span>
                    </span>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform duration-400 group-hover/next:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ReviewsPlaceholder />
    </>
  );
}
