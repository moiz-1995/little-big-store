/**
 * Domain model for LITTLE / BIG.
 *
 * These types are storage-agnostic on purpose. The mock repositories and the
 * future Supabase repositories both produce exactly these shapes, so no UI
 * component ever learns where its data came from.
 */

import type { AudienceId } from "./audience";

export type World = "little" | "big";

export type ProductStatus = "draft" | "published" | "archived";

/** Drives which detail fields the admin wizard asks for. */
export type ProductKind =
  | "kids-backpack"
  | "adult-backpack"
  | "laptop-bag"
  | "travel-bag"
  | "lunch-box"
  | "bottle"
  | "wallet"
  | "stationery"
  | "handbag"
  | "accessory"
  | "bundle";

export interface Category {
  id: string;
  slug: string;
  name: string;
  world: World;
  /** Short merchandising line shown on category tiles. */
  blurb?: string;
}

export interface Collection {
  id: string;
  slug: string;
  name: string;
  /** Editorial headline for the collection page hero. */
  headline: string;
  description: string;
  world: World | "both";
  featured: boolean;
}

export type MediaRole =
  | "front"
  | "angled"
  | "back"
  | "interior"
  | "detail"
  | "lifestyle"
  | "scale";

export interface ProductImage {
  id: string;
  /** Path or URL. Phase 2 swaps this for a Cloudinary/Supabase Storage URL. */
  src: string;
  alt: string;
  role: MediaRole;
  width: number;
  height: number;
  /** Dominant background colour — used for the gallery skeleton, avoids flash. */
  tone?: string;
  /** Which colourway this shot belongs to; lets a swatch filter the gallery. */
  colorName?: string;
}

export interface ProductVariant {
  id: string;
  /** e.g. "Slate", "Mango" */
  colorName: string;
  colorHex: string;
  /** Optional secondary axis, e.g. "18 L" or "Small". */
  size?: string;
  sku: string;
  stock: number;
  /** Overrides the product price when set. */
  priceOverride?: number;
  /** Index into product.images — lets a swatch retarget the gallery. */
  imageId?: string;
}

export interface ProductFeature {
  id: string;
  title: string;
  description: string;
  /** lucide icon name; purely decorative, never the only signal. */
  icon?: string;
}

/**
 * Every spec is an explicit, owner-entered fact. Nothing is inferred and
 * nothing is auto-claimed — see `lib/services/description-generator.ts`.
 */
export interface ProductSpecs {
  material?: string;
  capacityLitres?: number;
  volumeMl?: number;
  weightGrams?: number;
  dimensionsCm?: { w: number; h: number; d: number };
  compartments?: number;
  laptopCompartment?: boolean;
  laptopSizeInches?: number;
  bottlePocket?: boolean;
  ageRecommendation?: string;
  insulationHours?: number;
  closure?: string;
  straps?: string;
  waterResistant?: boolean;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  kind: ProductKind;
  world: World;
  /** Which life stages and household roles this piece is for. Drives the
   *  audience switcher and every /for/[audience] page. */
  audiences: AudienceId[];
  categoryId: string;
  collectionIds: string[];
  status: ProductStatus;

  /** One line under the name. Never a paragraph. */
  shortDescription: string;
  /** Body copy, plain paragraphs. The owner never writes HTML. */
  description: string[];

  price: number;
  compareAtPrice?: number;
  /** ADMIN ONLY. Never rendered on a storefront route. */
  costPrice?: number;
  sku: string;

  images: ProductImage[];
  variants: ProductVariant[];
  features: ProductFeature[];
  specs: ProductSpecs;

  careInstructions?: string[];
  includedItems?: string[];

  /** Products bundled together, by product id. Only for kind === "bundle". */
  bundleOf?: string[];

  lowStockThreshold: number;
  backordersAllowed: boolean;

  badge?: "new" | "bestseller" | "bundle" | "last-few";
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Cart                                                                */
/* ------------------------------------------------------------------ */

export interface CartLine {
  /** `${productId}:${variantId}` — stable identity for merges. */
  key: string;
  productId: string;
  variantId: string;
  quantity: number;
  addedAt: number;
}

/** A cart line joined with its product — what the UI actually renders. */
export interface ResolvedCartLine extends CartLine {
  product: Product;
  variant: ProductVariant;
  unitPrice: number;
  lineTotal: number;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  freeDeliveryRemaining: number;
  /** Brand-specific: what you are literally carrying. */
  totalLitres: number;
  totalGrams: number;
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export type OrderStatus =
  | "new"
  | "contacted"
  | "confirmed"
  | "packing"
  | "ready_to_ship"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "return_requested"
  | "returned";

export type PaymentStatus = "unpaid" | "paid" | "refunded" | "cod_pending";

export interface OrderItem {
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageSrc?: string;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  email?: string;
  address: string;
  area?: string;
  city: string;
  province: string;
  postalCode?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  customer: ShippingAddress;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  discountCode?: string;
  total: number;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  customerNotes?: string;
  internalNotes?: string;
  /** True for every order created by the Phase-1 mock checkout. */
  isDemo: boolean;
}

/* ------------------------------------------------------------------ */
/* Discounts / customers                                               */
/* ------------------------------------------------------------------ */

export interface Discount {
  id: string;
  code: string;
  type: "percent" | "fixed" | "free_delivery";
  value: number;
  minSubtotal?: number;
  active: boolean;
  usageCount: number;
  expiresAt?: string;
}

export interface Customer {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  city: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

/* ------------------------------------------------------------------ */
/* Query shapes                                                        */
/* ------------------------------------------------------------------ */

export type SortKey =
  | "featured"
  | "newest"
  | "price-asc"
  | "price-desc"
  | "name-asc";

export interface ProductQuery {
  world?: World;
  audience?: AudienceId;
  categorySlugs?: string[];
  collectionSlug?: string;
  kinds?: ProductKind[];
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sort?: SortKey;
  status?: ProductStatus;
  limit?: number;
}
