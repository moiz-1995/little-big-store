import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { repo } from "@/lib/repositories";
import { AUDIENCES, AUDIENCE_BY_ID, isAudienceId } from "@/lib/domain/audience";
import { CATEGORY_BY_SLUG, CATEGORY_BY_ID } from "@/data/taxonomy";
import { queryFromParams } from "@/lib/shop-query";
import { ProductCard, ProductGrid } from "@/components/storefront/product-card";
import { imageForColor } from "@/components/storefront/product-media";
import { ShopToolbar, ShopFilterRail } from "@/components/storefront/shop-controls";
import { AudienceThemeLock } from "@/components/storefront/audience-theme-lock";
import { Reveal, SplitLines } from "@/components/motion/primitives";
import { Eyebrow, IndexStrip } from "@/components/storefront/bits";
import { formatPKR } from "@/lib/format";
import { SITE } from "@/lib/site";

export async function generateStaticParams() {
  return AUDIENCES.map((a) => ({ audience: a.id }));
}

export async function generateMetadata(
  props: PageProps<"/for/[audience]">
): Promise<Metadata> {
  const { audience } = await props.params;
  const a = isAudienceId(audience) ? AUDIENCE_BY_ID.get(audience) : undefined;
  if (!a) return { title: "Not found" };

  return {
    title: `${a.label} — ${a.band}`,
    description: `${a.headline} ${a.description}`,
    alternates: { canonical: `/for/${a.id}` },
    openGraph: {
      title: `${a.label} — ${SITE.name}`,
      description: a.description,
    },
  };
}

export default async function AudiencePage(props: PageProps<"/for/[audience]">) {
  const [{ audience }, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ]);

  if (!isAudienceId(audience)) notFound();
  const a = AUDIENCE_BY_ID.get(audience)!;

  const query = queryFromParams(searchParams, { audience: a.id });
  const [products, heroProduct] = await Promise.all([
    repo.products.list(query),
    repo.products.getBySlug(a.heroSlug),
  ]);

  const heroImage = heroProduct
    ? imageForColor(heroProduct.images, heroProduct.variants[0]?.colorName, "front")
    : undefined;

  // Only offer filters for categories this audience actually has stock in.
  const presentCategoryIds = new Set(products.map((p) => p.categoryId));
  const categories = a.categorySlugs
    .map((slug) => CATEGORY_BY_SLUG.get(slug))
    .filter((c): c is NonNullable<typeof c> => !!c && presentCategoryIds.has(c.id));

  const otherCategories = [...presentCategoryIds]
    .map((id) => CATEGORY_BY_ID.get(id))
    .filter(
      (c): c is NonNullable<typeof c> => !!c && !a.categorySlugs.includes(c.slug)
    );

  const filterCategories = [...categories, ...otherCategories];

  return (
    <>
      {/* Landing here sets the theme, so a shared link arrives themed. */}
      <AudienceThemeLock audience={a.id} />

      {/* ---------------- themed hero ---------------- */}
      <section className="relative overflow-hidden bg-[var(--paper)]">
        <div className="shell grid items-center gap-10 py-14 lg:grid-cols-12 lg:gap-12 lg:py-20">
          <div className="lg:col-span-6">
            <div className="flex items-center gap-3">
              <Eyebrow className="text-world">{a.label}</Eyebrow>
              <span className="t-index text-muted-foreground">{a.band}</span>
            </div>

            <h1 className="t-h1 mt-5 text-[clamp(2rem,1.3rem+3.2vw,4rem)]">
              <SplitLines lines={[a.headline]} lineClassName="pb-[0.06em]" />
            </h1>

            <p className="t-lede mt-6 max-w-[48ch]">{a.description}</p>

            <div className="mt-8 flex flex-wrap gap-2">
              {filterCategories.slice(0, 5).map((c) => (
                <Link
                  key={c.id}
                  href={`/for/${a.id}?category=${c.slug}`}
                  className="btn-tactile inline-flex h-10 items-center rounded-full border border-input px-4 text-[0.8125rem] transition-colors hover:border-world hover:text-world"
                >
                  {c.name}
                </Link>
              ))}
            </div>

            <p className="t-index mt-8 text-muted-foreground">
              <span className="text-foreground" data-numeric>
                {products.length}
              </span>{" "}
              {products.length === 1 ? "piece" : "pieces"} for this stage
            </p>
          </div>

          {/* hero product */}
          {heroProduct && heroImage && (
            <Reveal className="lg:col-span-6" delay={0.1}>
              <Link href={`/products/${heroProduct.slug}`} className="group/hero block">
                {/* 4:5 matches the source plate — a wider crop decapitates the bag. */}
                <div className="relative mx-auto max-w-[26rem] overflow-hidden rounded-lg ring-1 ring-black/[0.06] lg:mr-0 lg:ml-auto">
                  <div className="relative aspect-4/5">
                    <Image
                      src={heroImage.src}
                      alt={heroImage.alt}
                      fill
                      sizes="(min-width:1024px) 26rem, 92vw"
                      loading="eager"
                      fetchPriority="high"
                      className="object-cover transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/hero:scale-[1.04]"
                    />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <p className="t-index text-world">Start here</p>
                    <h2 className="t-h3 mt-1.5">{heroProduct.name}</h2>
                    <IndexStrip specs={heroProduct.specs} max={3} className="mt-2" />
                  </div>
                  <span className="text-[1.0625rem] font-medium" data-numeric>
                    {formatPKR(heroProduct.price)}
                  </span>
                </div>
              </Link>
            </Reveal>
          )}
        </div>
      </section>

      {/* ---------------- the shop ---------------- */}
      <div className="shell pt-12 pb-24">
        <ShopToolbar
          categories={filterCategories}
          resultCount={products.length}
          showWorld={false}
        />

        <div className="mt-8 lg:grid lg:grid-cols-[14rem_1fr] lg:gap-12">
          <div className="hidden lg:block">
            <ShopFilterRail categories={filterCategories} showWorld={false} />
          </div>

          <div>
            {products.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-6 py-16 text-center">
                <h2 className="t-h3">Nothing here with those filters</h2>
                <p className="t-meta mx-auto mt-3 max-w-[42ch]">
                  Clear a filter, or look at everything we make for this stage.
                </p>
                <Link
                  href={`/for/${a.id}`}
                  className="btn-tactile mt-6 inline-flex h-11 items-center rounded-md bg-ink px-6 text-[0.6875rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
                >
                  Show all {a.label.toLowerCase()} pieces
                </Link>
              </div>
            ) : (
              <ProductGrid cols="wide">
                {products.map((p, i) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    eager={i < 3}
                    sizes="(min-width:1024px) 28vw, 45vw"
                  />
                ))}
              </ProductGrid>
            )}
          </div>
        </div>
      </div>

      {/* ---------------- move along the scale ---------------- */}
      <section className="border-t border-border bg-[var(--paper)] py-16">
        <div className="shell">
          <Eyebrow>Also on the scale</Eyebrow>
          <h2 className="t-h2 mt-3 max-w-[20ch]">
            Same standard, a different size.
          </h2>

          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {AUDIENCES.filter((x) => x.id !== a.id).map((x) => (
              <li key={x.id}>
                <Link
                  href={`/for/${x.id}`}
                  className="group/next flex items-center justify-between gap-4 rounded-lg border border-border bg-white px-5 py-4 transition-colors hover:border-foreground/25"
                >
                  <span>
                    <span className="block text-[0.9375rem] font-medium">{x.label}</span>
                    <span className="t-index mt-1 block text-muted-foreground">
                      {x.band}
                    </span>
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-400 group-hover/next:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
