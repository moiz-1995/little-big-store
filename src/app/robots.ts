import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Nothing here is secret, but none of it belongs in a search index.
        disallow: ["/admin", "/admin/", "/checkout", "/cart", "/search", "/wishlist"],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
