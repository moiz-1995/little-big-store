import Image from "next/image";
import { cn } from "@/lib/utils";
import type { ProductImage } from "@/lib/domain/types";

/**
 * The single place the app turns a ProductImage into pixels.
 *
 * PHASE 2: when real photography arrives from Cloudinary or Supabase Storage,
 * only this file changes — add the loader, keep the props. Nothing else in the
 * storefront touches next/image directly.
 */

export function ProductMedia({
  image,
  sizes,
  className,
  imgClassName,
  eager = false,
  ratio = "4/5",
}: {
  image: Pick<ProductImage, "src" | "alt" | "tone">;
  sizes: string;
  className?: string;
  imgClassName?: string;
  /** Above-the-fold LCP candidate. Next 16 wants loading/fetchPriority here,
   *  not `preload` — `preload` only injects a <link> and warns for LCP. */
  eager?: boolean;
  ratio?: "4/5" | "1/1" | "3/4" | "16/9";
}) {
  return (
    <div
      className={cn("relative overflow-hidden", className)}
      style={{
        aspectRatio: ratio.replace("/", " / "),
        // Painting the plate colour behind the image removes the white flash
        // on slow connections without needing a blur placeholder.
        backgroundColor: image.tone ?? "var(--paper-sunk)",
      }}
    >
      <Image
        src={image.src}
        alt={image.alt}
        fill
        sizes={sizes}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        className={cn("object-cover", imgClassName)}
      />
    </div>
  );
}

/** Picks the best image for a colourway, falling back sensibly. */
export function imageForColor(
  images: ProductImage[],
  colorName: string | undefined,
  role: ProductImage["role"] = "front"
): ProductImage | undefined {
  if (colorName) {
    const exact = images.find((i) => i.colorName === colorName && i.role === role);
    if (exact) return exact;
    const anyRole = images.find((i) => i.colorName === colorName);
    if (anyRole) return anyRole;
  }
  return images.find((i) => i.role === role) ?? images[0];
}

/** The shot revealed on card hover — an angle, never the same frame again. */
export function hoverImageForColor(
  images: ProductImage[],
  colorName: string | undefined
): ProductImage | undefined {
  const pref: ProductImage["role"][] = ["angled", "lifestyle", "interior", "detail"];
  for (const role of pref) {
    const hit = imageForColorStrict(images, colorName, role);
    if (hit) return hit;
  }
  return undefined;
}

function imageForColorStrict(
  images: ProductImage[],
  colorName: string | undefined,
  role: ProductImage["role"]
) {
  return colorName
    ? images.find((i) => i.colorName === colorName && i.role === role)
    : images.find((i) => i.role === role);
}
