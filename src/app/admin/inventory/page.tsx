import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, PackageX, TriangleAlert } from "lucide-react";
import { AdminPage, AdminCard, EmptyState } from "@/components/admin/shell";
import { adminRepo as repo } from "@/lib/repositories";
import { CATEGORY_BY_ID } from "@/data/taxonomy";
import { formatAmount, formatPKR, stockState } from "@/lib/format";
import { InventoryTable, type StockRow } from "@/components/admin/inventory-table";

export const metadata: Metadata = {
  title: "Stock",
  description: "Keep your shelf counts up to date.",
};

/** Needs attention first — that is the reason the owner opened this screen. */
const URGENCY = { out: 0, low: 1, in: 2 } as const;

export default async function InventoryPage() {
  const products = await repo.products.list({ status: "published", sort: "name-asc" });

  const rows: StockRow[] = [];
  for (const product of products) {
    const categoryName = CATEGORY_BY_ID.get(product.categoryId)?.name ?? "Uncategorised";

    for (const variant of product.variants) {
      // Prefer the photo of this exact colour so the owner recognises the row
      // from the shelf rather than from the product code.
      const image =
        product.images.find((i) => i.id === variant.imageId) ??
        product.images.find((i) => i.colorName === variant.colorName) ??
        product.images[0];

      rows.push({
        key: `${product.id}:${variant.id}`,
        productId: product.id,
        variantId: variant.id,
        productName: product.name,
        categoryName,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        size: variant.size,
        sku: variant.sku,
        stock: variant.stock,
        lowStockThreshold: product.lowStockThreshold,
        imageSrc: image?.src,
      });
    }
  }

  rows.sort((a, b) => {
    const byUrgency =
      URGENCY[stockState(a.stock, a.lowStockThreshold)] -
      URGENCY[stockState(b.stock, b.lowStockThreshold)];
    if (byUrgency !== 0) return byUrgency;
    return (
      a.productName.localeCompare(b.productName) ||
      a.colorName.localeCompare(b.colorName)
    );
  });

  const piecesOnShelf = rows.reduce((n, r) => n + r.stock, 0);
  const runningLow = rows.filter(
    (r) => stockState(r.stock, r.lowStockThreshold) === "low"
  ).length;
  const outOfStock = rows.filter(
    (r) => stockState(r.stock, r.lowStockThreshold) === "out"
  ).length;

  // Cost price is yours alone — it is never shown anywhere in the shop.
  const pricedProducts = products.filter((p) => typeof p.costPrice === "number");
  const shelfValue = pricedProducts.reduce(
    (sum, p) =>
      sum + p.variants.reduce((n, v) => n + v.stock * (p.costPrice as number), 0),
    0
  );
  const missingCostPrice = products.length - pricedProducts.length;

  // A product with no colours has nothing to count, so it would vanish from
  // this screen without explanation. Say so instead.
  const withoutColours = products.filter((p) => p.variants.length === 0);

  return (
    <AdminPage
      title="Stock"
      description="Count what is on your shelf and put the numbers in here. Change as many as you like — nothing reaches your shop until you press save."
    >
      {rows.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="Nothing to count yet"
          body="Add a product and give it at least one colour. Its stock will then appear here, ready for you to keep up to date."
          action={
            <Link
              href="/admin/products"
              className="btn-tactile flex h-11 items-center rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
            >
              Go to products
            </Link>
          }
        />
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Pieces on the shelf"
              value={formatAmount(piecesOnShelf)}
              note={`Across ${rows.length} colours of ${products.length} products.`}
            />
            <Stat
              label="Running low"
              value={formatAmount(runningLow)}
              note="At or below the low-stock level set on the product."
              tone={runningLow > 0 ? "warn" : "plain"}
            />
            <Stat
              label="Out of stock"
              value={formatAmount(outOfStock)}
              note="Customers cannot buy these colours right now."
              tone={outOfStock > 0 ? "bad" : "plain"}
            />
            <Stat
              label="Worth at cost"
              value={formatPKR(shelfValue, { compact: shelfValue >= 100000 })}
              note={
                missingCostPrice > 0
                  ? `${missingCostPrice} ${missingCostPrice === 1 ? "product has" : "products have"} no cost price yet, so they are not counted.`
                  : "What you paid for everything still on the shelf. Only you can see this."
              }
            />
          </div>

          <InventoryTable rows={rows} />

          {withoutColours.length > 0 && (
            <AdminCard className="mt-4">
              <div className="flex items-start gap-3">
                <TriangleAlert
                  className="mt-0.5 size-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-[0.875rem] font-medium">
                    {withoutColours.length}{" "}
                    {withoutColours.length === 1 ? "product has" : "products have"} no
                    colours set up
                  </p>
                  <p className="mt-1.5 text-[0.875rem] text-muted-foreground">
                    There is nothing to count for{" "}
                    {withoutColours.map((p) => p.name).join(", ")}. Add a colour on the
                    product page and it will show up on this screen.
                  </p>
                  <Link
                    href="/admin/products"
                    className="mt-3 inline-flex h-11 items-center rounded-md border border-border bg-white px-4 text-[0.875rem] font-medium hover:bg-paper-sunk"
                  >
                    Open products
                  </Link>
                </div>
              </div>
            </AdminCard>
          )}

          <AdminCard className="mt-4">
            <div className="flex items-start gap-3">
              <PackageX
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="max-w-[70ch] text-[0.875rem] text-muted-foreground">
                A colour set to <strong className="font-medium text-foreground">0</strong>{" "}
                stays on your shop page but cannot be added to a basket, so nobody
                orders something you cannot send. Draft and archived products are not
                listed here — only what is on sale.
              </p>
            </div>
          </AdminCard>
        </>
      )}
    </AdminPage>
  );
}

function Stat({
  label,
  value,
  note,
  tone = "plain",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "plain" | "warn" | "bad";
}) {
  const valueTone =
    tone === "warn" ? "text-warning" : tone === "bad" ? "text-destructive" : "";
  return (
    <AdminCard>
      <p className="text-[0.75rem] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
        {label}
      </p>
      <p
        data-numeric
        className={`mt-2 font-display text-[1.75rem] leading-none font-semibold tracking-[-0.02em] ${valueTone}`}
      >
        {value}
      </p>
      <p className="mt-2 text-[0.8125rem] leading-snug text-muted-foreground">{note}</p>
    </AdminCard>
  );
}
