import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, ImageIcon, TriangleAlert } from "lucide-react";
import { AdminPage, AdminCard, EmptyState } from "@/components/admin/shell";
import { MediaUploader } from "@/components/admin/media-uploader";
import { adminRepo as repo } from "@/lib/repositories";
import { PHOTO_GUIDE } from "@/lib/services/media";
import { CATEGORY_BY_ID } from "@/data/taxonomy";
import type { MediaRole, Product } from "@/lib/domain/types";

export const metadata: Metadata = {
  title: "Photos",
};

/**
 * The photo library.
 *
 * Two jobs, in this order: let the owner see every photo their shop is using
 * today, grouped by the product it belongs to; and let them practise picking
 * photos off their phone before anywhere exists to keep them.
 *
 * Shot-type wording is taken from PHOTO_GUIDE — the same list the picker uses —
 * so the owner never meets two different names for the same kind of photo.
 */

const SHOT_LABEL: Record<string, string> = Object.fromEntries(
  PHOTO_GUIDE.map((guide) => [guide.role.toLowerCase(), guide.role] as const)
);

const shotLabel = (role: MediaRole) => SHOT_LABEL[role] ?? role;

export default async function AdminMediaPage() {
  // Read through `repo`, and read all three shelves — a photo attached to a
  // product that is not live yet still takes up room and still needs checking.
  const [live, drafts, archived] = await Promise.all([
    repo.products.list({ status: "published" }),
    repo.products.list({ status: "draft" }),
    repo.products.list({ status: "archived" }),
  ]);

  const products = [...live, ...drafts, ...archived].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const totalPhotos = products.reduce((n, p) => n + p.images.length, 0);
  const withPhotos = products.filter((p) => p.images.length > 0);
  const withoutPhotos = products.filter((p) => p.images.length === 0);
  const shotTypesUsed = new Set(products.flatMap((p) => p.images.map((i) => i.role)));

  // The front shot is the one a customer sees first, everywhere. A product
  // missing one is not broken, but the owner should know about it.
  const missingFront = withPhotos.filter((p) => !p.images.some((i) => i.role === "front"));

  return (
    <AdminPage
      title="Photos"
      description="Every photo your shop is using right now, kept beside the product it belongs to. Check that the right photo is on the right product, then open anything you want to see the way a customer sees it."
    >
      <LibraryNotice />

      {/* ---------------- at a glance ---------------- */}
      <div className="mt-6">
        <AdminCard title="At a glance">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Photos in your shop"
              value={totalPhotos}
              hint="Counted across every product, live or not."
            />
            <Stat
              label="Products with photos"
              value={`${withPhotos.length} of ${products.length}`}
              hint={
                withoutPhotos.length === 0
                  ? "Every product has at least one photo."
                  : `${withoutPhotos.length} still have none.`
              }
            />
            <Stat
              label="Photos per product"
              value={
                withPhotos.length > 0
                  ? Math.round(totalPhotos / withPhotos.length)
                  : 0
              }
              hint="On average. Six to ten is a full set."
            />
            <Stat
              label="Kinds of shot used"
              value={`${shotTypesUsed.size} of ${PHOTO_GUIDE.length}`}
              hint="The seven kinds are explained below."
            />
          </div>

          {missingFront.length > 0 && (
            <div className="mt-4 flex items-start gap-3 rounded-md border border-mango-deep/40 bg-mango/10 p-4">
              <TriangleAlert
                className="mt-0.5 size-4 shrink-0 text-mango-deep"
                aria-hidden="true"
              />
              <p className="text-[0.875rem] text-muted-foreground">
                <span className="font-medium text-foreground">
                  {missingFront.length === 1
                    ? "One product has no front photo"
                    : `${missingFront.length} products have no front photo`}
                </span>{" "}
                — {missingFront.map((p) => p.name).join(", ")}. Your shop falls back to
                whatever photo comes first, which is rarely the one you would choose.
              </p>
            </div>
          )}
        </AdminCard>
      </div>

      {/* ---------------- the picker ---------------- */}
      <div id="add-photos" className="mt-6 scroll-mt-6">
        <AdminCard
          title="Add photos"
          description="Try it out with photos from your phone or computer. Nothing is uploaded yet — read the note below before you spend time on this."
        >
          <MediaUploader />
        </AdminCard>
      </div>

      {/* ---------------- what each shot is for ---------------- */}
      <div className="mt-6">
        <AdminCard
          title="The seven kinds of photo"
          description="A full set answers the questions a customer would otherwise message you about. Not every product needs all seven — a wallet has no interior worth showing."
        >
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PHOTO_GUIDE.map((guide) => (
              <div key={guide.role} className="rounded-md border border-border bg-paper/50 p-4">
                <dt className="text-[0.875rem] font-semibold">{guide.role}</dt>
                <dd className="mt-1 text-[0.875rem] text-muted-foreground">{guide.hint}</dd>
              </div>
            ))}
          </dl>
        </AdminCard>
      </div>

      {/* ---------------- the library ---------------- */}
      {totalPhotos === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={ImageIcon}
            title="No photos in your shop yet"
            body="When photos are attached to your products they will be listed here, grouped by product, with the kind of shot marked on each one."
          />
        </div>
      ) : (
        <>
          <JumpList products={withPhotos} />

          <h2 className="mt-10 mb-4 font-display text-[1.25rem] font-semibold tracking-[-0.01em]">
            Photos, product by product
          </h2>

          <div className="space-y-6">
            {withPhotos.map((product) => (
              <ProductPhotos key={product.id} product={product} />
            ))}
          </div>

          {withoutPhotos.length > 0 && (
            <div className="mt-6">
              <AdminCard
                title="Products with no photos"
                description="These will show as an empty grey plate in your shop until a photo is attached."
              >
                <ul className="space-y-2">
                  {withoutPhotos.map((product) => (
                    <li
                      key={product.id}
                      className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border pb-2 text-[0.9375rem] last:border-0 last:pb-0"
                    >
                      <span className="font-medium">{product.name}</span>
                      <span className="text-[0.8125rem] text-muted-foreground">
                        {CATEGORY_BY_ID.get(product.categoryId)?.name ?? "Uncategorised"}
                      </span>
                    </li>
                  ))}
                </ul>
              </AdminCard>
            </div>
          )}
        </>
      )}
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-md border border-border bg-paper/50 p-4">
      <p className="text-[0.6875rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
        {label}
      </p>
      <p data-numeric className="mt-2 font-display text-[1.5rem] font-semibold">
        {value}
      </p>
      <p className="mt-1 text-[0.8125rem] text-muted-foreground">{hint}</p>
    </div>
  );
}

/**
 * Says plainly what can and cannot be done here. One notice, at the top —
 * the picker further down carries its own separate warning about previews,
 * because that is a different promise being made.
 */
function LibraryNotice() {
  return (
    <div className="rounded-lg border border-dashed border-mango-deep/40 bg-mango/10 p-5">
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-mango-deep" aria-hidden="true" />
        <div>
          <h2 className="text-[0.9375rem] font-semibold">
            Look and check — swapping comes later
          </h2>
          <p className="mt-1.5 max-w-[64ch] text-[0.875rem] text-muted-foreground">
            The photos below are fixed while your shop is still running on practice
            information. Replacing a photo, reordering them, or choosing which one leads is
            not switched on yet — it arrives with the same update that makes everything you
            change stay changed. Until then, jot down any photo you want swapped and it will
            be handled for you.
          </p>
        </div>
      </div>
    </div>
  );
}

/** A quick way to reach one product on a page this long, especially on a phone. */
function JumpList({ products }: { products: Product[] }) {
  return (
    <div className="mt-6">
      <AdminCard title="Jump to a product">
        <ul className="flex flex-wrap gap-2">
          {products.map((product) => (
            <li key={product.id}>
              <a
                href={`#photos-${product.slug}`}
                className="inline-flex min-h-11 items-center rounded-md border border-border bg-white px-3 text-[0.875rem] transition-colors hover:bg-paper-sunk"
              >
                {product.name}
                <span className="ml-2 text-[0.75rem] text-muted-foreground" data-numeric>
                  {product.images.length}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </AdminCard>
    </div>
  );
}

function ProductPhotos({ product }: { product: Product }) {
  const categoryName = CATEGORY_BY_ID.get(product.categoryId)?.name ?? "Uncategorised";
  const colours = [
    ...new Set(product.images.map((i) => i.colorName).filter((c): c is string => !!c)),
  ];
  const shots = [...new Set(product.images.map((i) => shotLabel(i.role)))];

  return (
    <div id={`photos-${product.slug}`} className="scroll-mt-6">
      <AdminCard
        title={product.name}
        description={`${categoryName} · ${product.images.length} photos · ${
          colours.length > 0 ? colours.join(", ") : "one colour"
        }`}
        actions={
          <Link
            href={`/products/${product.slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-[0.875rem] font-medium underline-offset-4 transition-colors hover:bg-paper-sunk hover:underline"
          >
            See it in your shop
            <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">— opens in a new tab</span>
          </Link>
        }
      >
        <p className="text-[0.8125rem] text-muted-foreground">
          Shots on file: {shots.join(", ")}.
        </p>

        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {product.images.map((image) => (
            <li key={image.id}>
              <figure>
                <div
                  className="relative aspect-4/5 overflow-hidden rounded-md border border-border"
                  // The photo's own background colour sits behind it, so a slow
                  // connection shows the right shade rather than a white flash.
                  style={{ backgroundColor: image.tone ?? "var(--paper-sunk)" }}
                >
                  <Image
                    src={image.src}
                    alt={image.alt}
                    fill
                    sizes="(min-width: 1280px) 12vw, (min-width: 1024px) 20vw, (min-width: 640px) 28vw, 44vw"
                    loading="lazy"
                    className="object-cover"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[0.6875rem] font-medium">
                    {shotLabel(image.role)}
                  </span>
                </div>
                <figcaption className="mt-2">
                  <span className="block truncate text-[0.8125rem] font-medium">
                    {image.colorName ?? product.name}
                  </span>
                  <span className="block text-[0.75rem] text-muted-foreground" data-numeric>
                    {image.width} × {image.height}
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </AdminCard>
    </div>
  );
}
