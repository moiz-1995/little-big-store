import { CartProvider } from "@/lib/store/cart";
import { AudienceProvider } from "@/lib/store/audience";
import { AudienceBar } from "@/components/storefront/audience-switcher";
import { CartDrawer } from "@/components/storefront/cart-drawer";
import { SiteHeader, type AudienceNav } from "@/components/storefront/site-header";
import { SiteFooter } from "@/components/storefront/site-footer";
import { WhatsAppFloat } from "@/components/storefront/whatsapp-cta";
import { repo } from "@/lib/repositories";
import { imageForColor } from "@/components/storefront/product-media";
import { getAudienceId } from "@/lib/audience-cookie";
import { AUDIENCES } from "@/lib/domain/audience";
import { CATEGORY_BY_ID } from "@/data/taxonomy";

/**
 * Storefront shell.
 *
 * Builds the navigation from real stock: for each audience we resolve which of
 * its categories actually contain published products, how many there are, and
 * one piece to lead with. A category with nothing in it never appears in the
 * menu, so the shop can never send someone to an empty shelf.
 */
async function buildNav(): Promise<AudienceNav> {
  const entries = await Promise.all(
    AUDIENCES.map(async (a) => {
      const products = await repo.products.list({ audience: a.id, sort: "featured" });

      // Preferred order first, then anything else this audience happens to have.
      const present = new Set(products.map((p) => p.categoryId));
      const preferred = a.categorySlugs.filter((slug) =>
        products.some((p) => CATEGORY_BY_ID.get(p.categoryId)?.slug === slug)
      );
      const extra = [...present]
        .map((id) => CATEGORY_BY_ID.get(id)?.slug)
        .filter((s): s is string => !!s && !preferred.includes(s));

      const lead = products[0];
      const img = lead
        ? imageForColor(lead.images, lead.variants[0]?.colorName, "front")
        : undefined;

      return [
        a.id,
        {
          categorySlugs: [...preferred, ...extra],
          count: products.length,
          feature:
            lead && img
              ? { slug: lead.slug, name: lead.name, price: lead.price, image: img.src, alt: img.alt }
              : null,
        },
      ] as [string, AudienceNav[string]];
    })
  );

  return Object.fromEntries(entries);
}

export default async function StorefrontLayout({ children }: LayoutProps<"/">) {
  const [nav, audience] = await Promise.all([buildNav(), getAudienceId()]);

  return (
    <AudienceProvider initial={audience}>
      <CartProvider>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-[#f2efe9]"
        >
          Skip to content
        </a>

        <SiteHeader nav={nav} />
        <AudienceBar />

        <main id="main" className="flex-1">
          {children}
        </main>

        <SiteFooter />
        <CartDrawer />
        <WhatsAppFloat />
      </CartProvider>
    </AudienceProvider>
  );
}
