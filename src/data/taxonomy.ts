import type { Category, Collection } from "@/lib/domain/types";

/**
 * DEMO TAXONOMY — Phase 1.
 * Phase 2: `categories` and `collections` tables, edited from /admin/categories
 * and /admin/collections.
 */

export const CATEGORIES: Category[] = [
  // ---- LITTLE ----
  { id: "cat-school-backpacks", slug: "school-backpacks", name: "School Backpacks", world: "little", blurb: "Sized for a full timetable." },
  { id: "cat-preschool-backpacks", slug: "preschool-backpacks", name: "Preschool Backpacks", world: "little", blurb: "Small shoulders, short walks." },
  { id: "cat-lunch-bags", slug: "lunch-bags", name: "Lunch Bags", world: "little", blurb: "Soft-sided, wipes clean." },
  { id: "cat-lunch-boxes", slug: "lunch-boxes", name: "Lunch Boxes", world: "little", blurb: "Compartments that hold their shape." },
  { id: "cat-insulated-lunch-boxes", slug: "insulated-lunch-boxes", name: "Insulated Lunch Boxes", world: "little", blurb: "Warm at one, cold at three." },
  { id: "cat-kids-bottles", slug: "kids-bottles", name: "Water Bottles", world: "little", blurb: "Grip that fits a small hand." },
  { id: "cat-pencil-cases", slug: "pencil-cases", name: "Pencil Cases", world: "little", blurb: "One zip, everything inside." },
  { id: "cat-school-accessories", slug: "school-accessories", name: "School Accessories", world: "little", blurb: "The small things that go missing." },
  { id: "cat-matching-sets", slug: "matching-sets", name: "Matching Sets", world: "little", blurb: "Bag, bottle, box — one decision." },
  { id: "cat-stationery", slug: "stationery", name: "Stationery", world: "little", blurb: "Geometry boxes and the rest of the list." },

  // ---- BIG ----
  { id: "cat-everyday-backpacks", slug: "everyday-backpacks", name: "Everyday Backpacks", world: "big", blurb: "The one you stop thinking about." },
  { id: "cat-laptop-backpacks", slug: "laptop-backpacks", name: "Laptop Backpacks", world: "big", blurb: "Padded, suspended, protected." },
  { id: "cat-laptop-bags", slug: "laptop-bags", name: "Laptop Bags", world: "big", blurb: "Flat profile, full grip." },
  { id: "cat-office-bags", slug: "office-bags", name: "Office Bags", world: "big", blurb: "Structured enough to stand up." },
  { id: "cat-travel-backpacks", slug: "travel-backpacks", name: "Travel Backpacks", world: "big", blurb: "Cabin-sized, clamshell access." },
  { id: "cat-duffles", slug: "duffle-bags", name: "Duffle Bags", world: "big", blurb: "A weekend, packed once." },
  { id: "cat-crossbody", slug: "crossbody-bags", name: "Crossbody Bags", world: "big", blurb: "Hands free, phone reachable." },
  { id: "cat-slings", slug: "sling-bags", name: "Sling Bags", world: "big", blurb: "Front-worn, quick access." },
  { id: "cat-totes", slug: "totes", name: "Totes", world: "big", blurb: "Open top, honest volume." },
  { id: "cat-travel-accessories", slug: "travel-accessories", name: "Travel Accessories", world: "big", blurb: "Cubes, pouches, cables." },
  { id: "cat-bottles", slug: "bottles", name: "Bottles", world: "big", blurb: "Insulated, sealed, quiet." },
  { id: "cat-organizers", slug: "organizers", name: "Organizers", world: "big", blurb: "A place for the loose ends." },
  { id: "cat-wallets", slug: "wallets", name: "Wallets", world: "big", blurb: "Bifolds and card holders." },
  { id: "cat-handbags", slug: "handbags", name: "Handbags", world: "big", blurb: "Structured, with a base that stands." },
  { id: "cat-tumblers", slug: "tumblers", name: "Tumblers", world: "big", blurb: "Lidded, and they fit a cup holder." },
  { id: "cat-laptop-sleeves", slug: "laptop-sleeves", name: "Laptop Sleeves", world: "big", blurb: "Padding, and nothing else." },
  { id: "cat-gym-bags", slug: "gym-bags", name: "Gym Bags", world: "big", blurb: "Kit in, kit out." },
];

export const COLLECTIONS: Collection[] = [
  {
    id: "col-back-to-school",
    slug: "back-to-school",
    name: "Back to School",
    headline: "One list. Ticked off.",
    description:
      "Bags, boxes and bottles sized for a real school day — packed the night before, carried without complaint.",
    world: "little",
    featured: true,
  },
  {
    id: "col-little-carry",
    slug: "little-carry",
    name: "Little Carry",
    headline: "Small bag. Serious school day.",
    description: "Everything in the LITTLE world — preschool through secondary.",
    world: "little",
    featured: true,
  },
  {
    id: "col-big-carry",
    slug: "big-carry",
    name: "Big Carry",
    headline: "Work bag. Without the work-bag energy.",
    description: "Everything in the BIG world — commuting, working, travelling.",
    world: "big",
    featured: true,
  },
  {
    id: "col-lunch-hydration",
    slug: "lunch-hydration",
    name: "Lunch & Hydration",
    headline: "Lunch has entered the chat.",
    description: "Insulated boxes and sealed bottles, for lunchboxes and desks alike.",
    world: "both",
    featured: true,
  },
  {
    id: "col-work-commute",
    slug: "work-commute",
    name: "Work & Commute",
    headline: "Packed for Monday.",
    description: "Laptop-first bags built around a commute that starts before the coffee does.",
    world: "big",
    featured: true,
  },
  {
    id: "col-travel",
    slug: "travel",
    name: "Travel",
    headline: "Cabin-sized. Trip-shaped.",
    description: "Duffles and travel packs that survive a boot, an overhead bin and a rickshaw.",
    world: "big",
    featured: true,
  },
  {
    id: "col-new-drops",
    slug: "new-drops",
    name: "New Drops",
    headline: "Just landed.",
    description: "The most recent additions to the index.",
    world: "both",
    featured: true,
  },
  {
    id: "col-best-sellers",
    slug: "best-sellers",
    name: "Best Sellers",
    headline: "What keeps going out.",
    description: "The pieces that leave the shelf fastest.",
    world: "both",
    featured: true,
  },
  {
    id: "col-bundles",
    slug: "bundles",
    name: "Bundles",
    headline: "Bag, bottle, box. One decision.",
    description: "Sets priced below the sum of their parts.",
    world: "both",
    featured: true,
  },
  {
    id: "col-gifts",
    slug: "gifts",
    name: "Gifts",
    headline: "Good things go with you.",
    description: "Easy to give, genuinely used.",
    world: "both",
    featured: false,
  },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));
export const COLLECTION_BY_SLUG = new Map(COLLECTIONS.map((c) => [c.slug, c]));

/** Top-level shop navigation. Order is deliberate: worlds first, then use-cases. */
export const SHOP_NAV = [
  { label: "Shop All", href: "/shop" },
  { label: "Little", href: "/shop/little-carry" },
  { label: "Big", href: "/shop/big-carry" },
  { label: "Lunch & Hydration", href: "/shop/lunch-hydration" },
  { label: "Work & Commute", href: "/shop/work-commute" },
  { label: "Travel", href: "/shop/travel" },
  { label: "Bundles", href: "/shop/bundles" },
] as const;
