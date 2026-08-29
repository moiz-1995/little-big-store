import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { AdminPage } from "@/components/admin/shell";
import { ProductEditor } from "@/components/admin/product-editor";
import { adminRepo as repo } from "@/lib/repositories";
import { relativeDays } from "@/lib/format";
import { saveProduct } from "./actions";

/**
 * EDIT PRODUCT.
 *
 * A Server Component: it reads the product, the categories and the collections,
 * then hands them to the one client component that needs to be interactive.
 * The save action is passed down as a prop so the form has exactly one way to
 * write, and that way runs on the server.
 */

export async function generateMetadata(
  props: PageProps<"/admin/products/[id]">
): Promise<Metadata> {
  const { id } = await props.params;
  const product = await repo.products.getById(id);
  return { title: product ? product.name : "Product not found" };
}

export default async function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  const { id } = await props.params;
  const product = await repo.products.getById(id);
  if (!product) notFound();

  const [categories, collections] = await Promise.all([
    repo.categories.list(),
    repo.collections.list(),
  ]);

  const linkClass =
    "inline-flex h-11 items-center gap-2 rounded-md border border-border bg-white px-4 text-[0.875rem] font-medium transition-colors hover:bg-paper-sunk";

  return (
    <AdminPage
      title={product.name}
      description={`Change anything below, then save at the bottom of the page. Last changed ${relativeDays(
        product.updatedAt
      )}.`}
      actions={
        <>
          <Link href="/admin/products" className={linkClass}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            All products
          </Link>
          <Link
            href={`/products/${product.slug}`}
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            See it in the shop
          </Link>
        </>
      }
    >
      <ProductEditor
        product={product}
        categories={categories}
        collections={collections}
        saveAction={saveProduct}
      />
    </AdminPage>
  );
}
