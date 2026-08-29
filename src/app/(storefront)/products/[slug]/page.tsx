import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { repo } from "@/lib/repositories";
import { CATEGORY_BY_ID } from "@/data/taxonomy";
import { SITE, COMMERCE } from "@/lib/site";
import { formatPKR, indexLine, totalStock } from "@/lib/format";
import { ProductDetail, StickyBuyBar } from "@/components/storefront/product-detail";
import { ProductCard, ProductGrid } from "@/components/storefront/product-card";
import { RecentlyViewed } from "@/components/storefront/recently-viewed";
import { SectionHead } from "@/components/storefront/home/sections";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { Product } from "@/lib/domain/types";

export async function generateStaticParams() {
  const products = await repo.products.list();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(
  props: PageProps<"/products/[slug]">
): Promise<Metadata> {
  const { slug } = await props.params;
  const product = await repo.products.getBySlug(slug);
  if (!product) return { title: "Product not found" };

  const image = product.images[0];
  return {
    title: product.name,
    description: `${product.shortDescription} ${formatPKR(product.price)}. Cash on delivery across Pakistan.`,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      type: "website",
      title: `${product.name} — ${SITE.name}`,
      description: product.shortDescription,
      images: image ? [{ url: image.src, width: image.width, height: image.height, alt: image.alt }] : [],
    },
  };
}

/** Product structured data. Only facts that exist on the record are emitted. */
function productJsonLd(product: Product, categoryName?: string) {
  const stock = totalStock(product);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription,
    sku: product.sku,
    category: categoryName,
    image: product.images.slice(0, 4).map((i) => `${SITE.url}${i.src}`),
    brand: { "@type": "Brand", name: SITE.name },
    offers: {
      "@type": "Offer",
      priceCurrency: COMMERCE.currency,
      price: product.price,
      availability: stock > 0
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      url: `${SITE.url}/products/${product.slug}`,
    },
  };
}

function breadcrumbJsonLd(product: Product, categoryName: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Shop", item: `${SITE.url}/shop` },
      { "@type": "ListItem", position: 2, name: categoryName, item: `${SITE.url}/shop` },
      { "@type": "ListItem", position: 3, name: product.name, item: `${SITE.url}/products/${product.slug}` },
    ],
  };
}

export default async function ProductPage(props: PageProps<"/products/[slug]">) {
  const { slug } = await props.params;
  const product = await repo.products.getBySlug(slug);
  if (!product || product.status !== "published") notFound();

  const category = CATEGORY_BY_ID.get(product.categoryId);
  const [related, bundleItems] = await Promise.all([
    repo.products.related(product, 4),
    product.bundleOf?.length ? repo.products.getMany(product.bundleOf) : Promise.resolve([]),
  ]);

  const specRows: Array<[string, string]> = [];
  const s = product.specs;
  if (s.material) specRows.push(["Material", s.material]);
  if (s.capacityLitres) specRows.push(["Capacity", `${s.capacityLitres} litres`]);
  if (s.volumeMl) specRows.push(["Volume", `${s.volumeMl} ml`]);
  if (s.dimensionsCm)
    specRows.push(["Dimensions", `${s.dimensionsCm.w} × ${s.dimensionsCm.h} × ${s.dimensionsCm.d} cm`]);
  if (s.weightGrams)
    specRows.push([
      "Weight",
      s.weightGrams >= 1000 ? `${(s.weightGrams / 1000).toFixed(2)} kg` : `${s.weightGrams} g`,
    ]);
  if (s.compartments) specRows.push(["Compartments", String(s.compartments)]);
  if (s.laptopSizeInches) specRows.push(["Fits laptop up to", `${s.laptopSizeInches}"`]);
  if (s.insulationHours) specRows.push(["Holds temperature", `up to ${s.insulationHours} hours`]);
  if (s.closure) specRows.push(["Closure", s.closure]);
  if (s.straps) specRows.push(["Straps", s.straps]);
  if (s.bottlePocket) specRows.push(["Bottle pocket", "Yes"]);
  if (s.waterResistant) specRows.push(["Water resistance", "Water-resistant coating"]);
  if (s.ageRecommendation) specRows.push(["Suggested age", s.ageRecommendation]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd(product, category?.name)) }}
      />
      {category && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(product, category.name)) }}
        />
      )}

      <div className="shell pt-6 pb-20 md:pb-28" data-world={product.world}>
        {/* breadcrumbs */}
        <nav aria-label="Breadcrumb" className="mb-8">
          <ol className="t-index flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <li>
              <Link href="/shop" className="hover:text-foreground">Shop</Link>
            </li>
            <ChevronRight className="size-3 opacity-50" aria-hidden="true" />
            <li>
              <Link href={`/shop/${product.world}-carry`} className="hover:text-foreground">
                {product.world}
              </Link>
            </li>
            {category && (
              <>
                <ChevronRight className="size-3 opacity-50" aria-hidden="true" />
                <li>
                  <Link href={`/shop?category=${category.slug}`} className="hover:text-foreground">
                    {category.name}
                  </Link>
                </li>
              </>
            )}
            <ChevronRight className="size-3 opacity-50" aria-hidden="true" />
            <li aria-current="page" className="text-foreground">{product.name}</li>
          </ol>
        </nav>

        <ProductDetail product={product} />

        {/* ---------------- details, progressively disclosed ---------------- */}
        <div className="mt-20 grid gap-12 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-7">
            <h2 className="t-h2 text-[clamp(1.5rem,1.1rem+1.4vw,2.25rem)]">
              About this {product.kind === "bundle" ? "set" : "piece"}
            </h2>
            <div className="mt-5 space-y-4">
              {product.description.map((para, i) => (
                <p key={i} className="t-lede text-[1.0625rem] text-foreground/80">
                  {para}
                </p>
              ))}
            </div>

            {/* features */}
            {product.features.length > 0 && (
              <ul className="mt-10 grid gap-px overflow-hidden rounded-lg bg-border sm:grid-cols-2">
                {product.features.map((f, i) => (
                  <li key={f.id} className="bg-[#f6f4f0] p-5">
                    <p className="t-index text-muted-foreground/70" data-numeric>
                      {String(i + 1).padStart(2, "0")}
                    </p>
                    <h3 className="t-h3 mt-2.5 text-[1rem]">{f.title}</h3>
                    <p className="t-meta mt-1.5">{f.description}</p>
                  </li>
                ))}
              </ul>
            )}

            {/* what's in the set */}
            {bundleItems.length > 0 && (
              <div className="mt-10">
                <h3 className="t-h3">What is in the set</h3>
                <ul className="mt-4 divide-y divide-border">
                  {bundleItems.map((b) => (
                    <li key={b.id} className="flex items-baseline justify-between gap-4 py-3">
                      <Link href={`/products/${b.slug}`} className="text-[0.9375rem] font-medium hover:opacity-70">
                        {b.name}
                      </Link>
                      <span className="t-index text-muted-foreground" data-numeric>
                        {formatPKR(b.price)} on its own
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* accordion column */}
          <div className="lg:col-span-5">
            <Accordion type="multiple" defaultValue={["specs"]} className="w-full">
              {specRows.length > 0 && (
                <AccordionItem value="specs">
                  <AccordionTrigger className="text-[0.9375rem]">Specifications</AccordionTrigger>
                  <AccordionContent>
                    <dl className="divide-y divide-border">
                      {specRows.map(([k, v]) => (
                        <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
                          <dt className="t-index text-muted-foreground">{k}</dt>
                          <dd className="text-right text-[0.875rem]" data-numeric>{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </AccordionContent>
                </AccordionItem>
              )}

              {product.includedItems && product.includedItems.length > 0 && (
                <AccordionItem value="included">
                  <AccordionTrigger className="text-[0.9375rem]">What&apos;s included</AccordionTrigger>
                  <AccordionContent>
                    <ul className="space-y-2">
                      {product.includedItems.map((i) => (
                        <li key={i} className="flex gap-3 text-[0.875rem]">
                          <span className="t-index text-muted-foreground">—</span>
                          {i}
                        </li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              )}

              {product.careInstructions && product.careInstructions.length > 0 && (
                <AccordionItem value="care">
                  <AccordionTrigger className="text-[0.9375rem]">Care</AccordionTrigger>
                  <AccordionContent>
                    <ul className="space-y-2">
                      {product.careInstructions.map((c) => (
                        <li key={c} className="flex gap-3 text-[0.875rem]">
                          <span className="t-index text-muted-foreground">—</span>
                          {c}
                        </li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              )}

              <AccordionItem value="delivery">
                <AccordionTrigger className="text-[0.9375rem]">Delivery &amp; returns</AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-3 text-[0.875rem] text-muted-foreground">
                    <p>
                      Cash on delivery is available across Pakistan. Orders ship from Rawalpindi
                      in {COMMERCE.deliveryEstimate} to major cities and{" "}
                      {COMMERCE.deliveryEstimateRemote} elsewhere.
                    </p>
                    <p>
                      Free delivery on orders over {formatPKR(COMMERCE.freeDeliveryThreshold)};
                      otherwise {formatPKR(COMMERCE.standardDeliveryFee)}.
                    </p>
                    <p>
                      Returns within {COMMERCE.returnWindowDays} days, unused and with tags.{" "}
                      <Link href="/delivery-returns" className="underline underline-offset-4">
                        Full policy
                      </Link>
                      .
                    </p>
                  </div>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="faq">
                <AccordionTrigger className="text-[0.9375rem]">Common questions</AccordionTrigger>
                <AccordionContent>
                  <dl className="space-y-4 text-[0.875rem]">
                    <div>
                      <dt className="font-medium">How do I pay?</dt>
                      <dd className="mt-1 text-muted-foreground">
                        Cash on delivery or bank transfer. Card and wallet payments are coming.
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Can I change my order?</dt>
                      <dd className="mt-1 text-muted-foreground">
                        Yes, before it ships. Message us with your order number.
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Is the colour accurate?</dt>
                      <dd className="mt-1 text-muted-foreground">
                        Product images are studio renders while we photograph the first
                        production run. Shades may vary slightly.
                      </dd>
                    </div>
                  </dl>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            {/* the measured summary, restated as a card */}
            <div className="mt-8 rounded-lg border border-border bg-paper/60 p-5">
              <p className="t-eyebrow text-muted-foreground">The Carry Index</p>
              <ul className="mt-4 space-y-2.5">
                {indexLine(product.specs).map((line) => (
                  <li key={line} className="t-index flex items-center gap-3">
                    <span className="h-px flex-1 bg-border" aria-hidden="true" />
                    <span className="text-foreground">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* ---------------- related ---------------- */}
        {related.length > 0 && (
          <section className="mt-24" aria-label="You might also like">
            <SectionHead eyebrow="Goes with it" title="You might also like" href="/shop" />
            <ProductGrid>
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </ProductGrid>
          </section>
        )}

        <RecentlyViewed currentProductId={product.id} />
      </div>

      <StickyBuyBar product={product} />
    </>
  );
}
