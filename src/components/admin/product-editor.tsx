"use client";

import Image from "next/image";
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Check,
  ChevronDown,
  ImageIcon,
  Info,
  Loader2,
  Lock,
  Palette,
  Plus,
  TriangleAlert,
  Trash2,
  X,
} from "lucide-react";
import { AdminCard, EmptyState } from "@/components/admin/shell";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import type {
  Category,
  Collection,
  MediaRole,
  Product,
  ProductFeature,
  ProductKind,
  ProductSpecs,
  ProductStatus,
  ProductVariant,
} from "@/lib/domain/types";

/**
 * EDIT PRODUCT — one long, calm form.
 *
 * Deliberately not a wizard. The wizard exists to walk the owner through a
 * product that does not exist yet; editing one that already sells needs the
 * opposite — everything visible at once, nothing hidden behind a "next".
 *
 * COST PRICE lives on this screen. It is admin-only and must never be handed
 * to a storefront component; nothing in `src/components/storefront` imports
 * from here.
 */

/* ------------------------------------------------------------------ */
/* The editable shape                                                  */
/* ------------------------------------------------------------------ */

/**
 * Only the fields this screen can change. Slug, world, audiences, photos and
 * written description are edited elsewhere, so they are carried through
 * untouched by the save action rather than round-tripped through the browser.
 *
 * The save action imports this type only (`import type`), so no browser code
 * is pulled onto the server.
 */
export interface ProductDraft {
  name: string;
  categoryId: string;
  collectionIds: string[];
  shortDescription: string;
  status: ProductStatus;
  price: number;
  compareAtPrice?: number;
  costPrice?: number;
  specs: ProductSpecs;
  features: ProductFeature[];
  variants: ProductVariant[];
  lowStockThreshold: number;
  backordersAllowed: boolean;
}

export type SaveResult =
  | { ok: true; message: string; savedAt: string; saved: ProductDraft }
  | { ok: false; message: string };

/* ------------------------------------------------------------------ */
/* Plain-language lookups                                              */
/* ------------------------------------------------------------------ */

const KIND_LABEL: Record<ProductKind, string> = {
  "kids-backpack": "Kids backpack",
  "adult-backpack": "Backpack",
  "laptop-bag": "Laptop bag",
  "travel-bag": "Travel bag",
  "lunch-box": "Lunch box",
  bottle: "Bottle",
  wallet: "Wallet",
  stationery: "Stationery",
  handbag: "Handbag",
  accessory: "Everyday piece",
  bundle: "Set",
};

const PHOTO_ROLE_LABEL: Record<MediaRole, string> = {
  front: "Front",
  angled: "At an angle",
  back: "Back and straps",
  interior: "Inside",
  detail: "Close up",
  lifestyle: "Being used",
  scale: "With sizes marked",
};

const STATUS_CHOICES: { id: ProductStatus; label: string; body: string }[] = [
  {
    id: "published",
    label: "In the shop",
    body: "Customers can see it and buy it.",
  },
  {
    id: "draft",
    label: "Hidden",
    body: "Only you can see it. Nothing you have written is lost.",
  },
  {
    id: "archived",
    label: "Put away",
    body: "Out of the shop and out of your everyday lists. Past orders keep it.",
  },
];

/* ------------------------------------------------------------------ */
/* Which measurements each kind of product actually has                */
/* ------------------------------------------------------------------ */

type SpecKey = keyof ProductSpecs;

interface SpecFieldDef {
  label: string;
  control: "text" | "number" | "yesno" | "size";
  hint?: string;
  suffix?: string;
  step?: string;
  placeholder?: string;
}

const SPEC_FIELDS: Record<SpecKey, SpecFieldDef> = {
  material: {
    label: "What it is made of",
    control: "text",
    placeholder: "600D polyester with a coated base",
    hint: "Plain words are fine.",
  },
  capacityLitres: { label: "How much it holds", control: "number", suffix: "litres", step: "0.5" },
  volumeMl: { label: "How much it holds", control: "number", suffix: "ml", step: "10" },
  weightGrams: { label: "Weight when empty", control: "number", suffix: "grams", step: "10" },
  dimensionsCm: {
    label: "Size",
    control: "size",
    hint: "Width, height and depth in centimetres.",
  },
  compartments: { label: "How many compartments", control: "number", step: "1" },
  laptopCompartment: {
    label: "Has a padded laptop section",
    control: "yesno",
  },
  laptopSizeInches: {
    label: "Biggest laptop that fits",
    control: "number",
    suffix: "inches",
    step: "0.5",
  },
  bottlePocket: { label: "Has a bottle pocket", control: "yesno" },
  ageRecommendation: {
    label: "Ages it suits",
    control: "text",
    placeholder: "5–11 years",
  },
  insulationHours: {
    label: "Keeps food or drink hot or cold for",
    control: "number",
    suffix: "hours",
    step: "1",
    hint: "Leave empty if it is not insulated. The shop never claims this for you.",
  },
  closure: { label: "How it closes", control: "text", placeholder: "Two-way zip" },
  straps: {
    label: "Straps or handles",
    control: "text",
    placeholder: "Padded, adjustable shoulder straps",
  },
  waterResistant: {
    label: "Shrugs off light rain",
    control: "yesno",
    hint: "Only tick this if it truly does. The shop writes “water-resistant”, never “waterproof”.",
  },
};

/** The measurements worth asking for, per kind. Nothing irrelevant is shown. */
const KIND_SPECS: Record<ProductKind, SpecKey[]> = {
  "kids-backpack": [
    "capacityLitres",
    "dimensionsCm",
    "weightGrams",
    "material",
    "compartments",
    "ageRecommendation",
    "straps",
    "bottlePocket",
    "waterResistant",
  ],
  "adult-backpack": [
    "capacityLitres",
    "dimensionsCm",
    "weightGrams",
    "material",
    "compartments",
    "laptopSizeInches",
    "straps",
    "laptopCompartment",
    "bottlePocket",
    "waterResistant",
  ],
  "laptop-bag": [
    "dimensionsCm",
    "weightGrams",
    "material",
    "compartments",
    "laptopSizeInches",
    "closure",
    "straps",
    "laptopCompartment",
    "waterResistant",
  ],
  "travel-bag": [
    "capacityLitres",
    "dimensionsCm",
    "weightGrams",
    "material",
    "compartments",
    "laptopSizeInches",
    "closure",
    "straps",
    "laptopCompartment",
    "waterResistant",
  ],
  "lunch-box": [
    "volumeMl",
    "dimensionsCm",
    "weightGrams",
    "material",
    "compartments",
    "insulationHours",
    "closure",
    "ageRecommendation",
  ],
  bottle: ["volumeMl", "dimensionsCm", "weightGrams", "material", "insulationHours", "closure"],
  wallet: ["dimensionsCm", "weightGrams", "material", "compartments", "closure"],
  stationery: [
    "dimensionsCm",
    "weightGrams",
    "material",
    "compartments",
    "closure",
    "ageRecommendation",
  ],
  handbag: [
    "capacityLitres",
    "dimensionsCm",
    "weightGrams",
    "material",
    "compartments",
    "closure",
    "straps",
    "waterResistant",
  ],
  accessory: ["dimensionsCm", "weightGrams", "material", "closure"],
  bundle: ["weightGrams", "material", "ageRecommendation"],
};

/* ------------------------------------------------------------------ */
/* Shared class strings — 44px targets, matching the rest of admin      */
/* ------------------------------------------------------------------ */

const FIELD =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-[0.9375rem] outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:bg-paper disabled:text-muted-foreground";
const LABEL = "block text-[0.8125rem] font-medium";
const HINT = "mt-1.5 text-[0.8125rem] text-muted-foreground";
const PRIMARY_BTN =
  "btn-tactile inline-flex h-11 items-center justify-center gap-2 rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase disabled:opacity-50";
const SECONDARY_BTN =
  "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-white px-4 text-[0.8125rem] font-medium transition-colors hover:bg-paper-sunk";
const DANGER_BTN =
  "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-4 text-[0.8125rem] font-medium text-destructive transition-colors hover:bg-destructive/20";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Empty, nonsense and zero all mean "not entered" for optional numbers. */
function optionalNumber(raw: string): number | undefined {
  const t = raw.trim();
  if (t === "") return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** Whole units, never negative — stock and rupees. */
function wholeNumber(raw: string): number {
  const n = Number(raw.trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function toDraft(p: Product): ProductDraft {
  return {
    name: p.name,
    categoryId: p.categoryId,
    collectionIds: [...p.collectionIds],
    shortDescription: p.shortDescription,
    status: p.status,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    costPrice: p.costPrice,
    specs: {
      ...p.specs,
      dimensionsCm: p.specs.dimensionsCm ? { ...p.specs.dimensionsCm } : undefined,
    },
    features: p.features.map((f) => ({ ...f })),
    variants: p.variants.map((v) => ({ ...v })),
    lowStockThreshold: p.lowStockThreshold,
    backordersAllowed: p.backordersAllowed,
  };
}

/* ------------------------------------------------------------------ */
/* The editor                                                          */
/* ------------------------------------------------------------------ */

export function ProductEditor({
  product,
  categories,
  collections,
  saveAction,
}: {
  product: Product;
  categories: Category[];
  collections: Collection[];
  saveAction: (id: string, draft: ProductDraft) => Promise<SaveResult>;
}) {
  const [draft, setDraft] = useState<ProductDraft>(() => toDraft(product));
  /** What is currently stored. The save bar compares against this. */
  const [saved, setSaved] = useState<ProductDraft>(() => toDraft(product));
  const [notice, setNotice] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmRemoveColour, setConfirmRemoveColour] = useState<string | null>(null);
  const [confirmRemoveFeature, setConfirmRemoveFeature] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const newRowCount = useRef(0);

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(saved),
    [draft, saved]
  );

  // The browser's own "leave site?" prompt. It is the only warning that works
  // when the owner closes the tab mid-edit, which is exactly when it matters.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /* ---------------- derived numbers ---------------- */

  const stockNow = draft.variants.reduce((n, v) => n + v.stock, 0);
  const profit = draft.costPrice != null ? draft.price - draft.costPrice : null;
  const margin =
    profit != null && draft.price > 0 ? Math.round((profit / draft.price) * 100) : null;

  const specKeys = KIND_SPECS[product.kind] ?? [];

  /** Owner protection: a product in the shop with no price or no photo is a
   *  broken listing, so those two are hard stops, not warnings. */
  const publishBlockers: string[] = [];
  if (draft.price <= 0) publishBlockers.push("a selling price");
  if (product.images.length === 0) publishBlockers.push("at least one photo");
  const canPublish = publishBlockers.length === 0;
  const publishBlocked = draft.status === "published" && !canPublish;

  /* ---------------- updates ---------------- */

  function set<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }) as ProductDraft);
  }

  function setSpec<K extends SpecKey>(key: K, value: ProductSpecs[K]) {
    setDraft((d) => ({ ...d, specs: { ...d.specs, [key]: value } as ProductSpecs }));
  }

  function setDimension(axis: "w" | "h" | "d", raw: string) {
    setDraft((d) => {
      const current = d.specs.dimensionsCm ?? { w: 0, h: 0, d: 0 };
      const next = { ...current, [axis]: optionalNumber(raw) ?? 0 };
      const empty = next.w <= 0 && next.h <= 0 && next.d <= 0;
      return { ...d, specs: { ...d.specs, dimensionsCm: empty ? undefined : next } };
    });
  }

  function patchVariant(id: string, patch: Partial<ProductVariant>) {
    setDraft((d) => ({
      ...d,
      variants: d.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  }

  function patchFeature(id: string, patch: Partial<ProductFeature>) {
    setDraft((d) => ({
      ...d,
      features: d.features.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }

  function toggleCollection(id: string, on: boolean) {
    setDraft((d) => ({
      ...d,
      collectionIds: on
        ? [...d.collectionIds, id]
        : d.collectionIds.filter((c) => c !== id),
    }));
  }

  function addFeature() {
    newRowCount.current += 1;
    const id = `feature-new-${newRowCount.current}`;
    setDraft((d) => ({ ...d, features: [...d.features, { id, title: "", description: "" }] }));
  }

  function addVariant() {
    newRowCount.current += 1;
    const id = `colour-new-${newRowCount.current}`;
    setDraft((d) => ({
      ...d,
      variants: [
        ...d.variants,
        { id, colorName: "", colorHex: "#4a5560", sku: `${product.sku}-NEW`, stock: 0 },
      ],
    }));
  }

  /* ---------------- save / discard ---------------- */

  function save() {
    const payload: ProductDraft = {
      ...draft,
      name: draft.name.trim(),
      shortDescription: draft.shortDescription.trim(),
    };
    setNotice(null);
    startTransition(async () => {
      const result = await saveAction(product.id, payload);
      if (result.ok) {
        // The action hands back exactly what it stored, so the save bar can
        // never claim "unsaved changes" over a difference we tidied up.
        setDraft(result.saved);
        setSaved(result.saved);
        setNotice({ tone: "good", text: result.message });
      } else {
        setNotice({ tone: "bad", text: result.message });
      }
    });
  }

  function discard() {
    setDraft(saved);
    setConfirmDiscard(false);
    setConfirmRemoveColour(null);
    setConfirmRemoveFeature(null);
    setNotice(null);
  }

  const littleCategories = categories.filter((c) => c.world === "little");
  const bigCategories = categories.filter((c) => c.world === "big");

  return (
    <>
      {notice && (
        <div
          role="status"
          className={cn(
            "mb-6 flex items-start gap-3 rounded-md border p-4",
            notice.tone === "good"
              ? "border-sage-deep/30 bg-sage/15"
              : "border-destructive/30 bg-destructive/10"
          )}
        >
          {notice.tone === "good" ? (
            <Check className="mt-0.5 size-4 shrink-0 text-sage-deep" aria-hidden="true" />
          ) : (
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          )}
          <p className="flex-1 text-[0.875rem]">{notice.text}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Hide this message"
            className="-m-2 grid size-11 shrink-0 place-items-center rounded-md hover:bg-white/60"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        {/* ============================================================ */}
        {/* Main column                                                  */}
        {/* ============================================================ */}
        <div className="min-w-0 space-y-6">
          {/* ---------------- Basics ---------------- */}
          <AdminCard
            title="The basics"
            description="The name, the group it sits in, and the one line under the name."
          >
            <div className="space-y-5">
              <div>
                <label htmlFor="product-name" className={LABEL}>
                  Product name
                </label>
                <input
                  id="product-name"
                  value={draft.name}
                  onChange={(e) => set("name", e.target.value)}
                  className={cn(FIELD, "mt-2")}
                  aria-describedby="product-name-hint"
                />
                <p id="product-name-hint" className={HINT}>
                  What a customer sees first. Keep it short — “Orbit Kids Backpack”, not a
                  sentence.
                </p>
              </div>

              <div>
                <label htmlFor="product-short" className={LABEL}>
                  One line under the name
                </label>
                <textarea
                  id="product-short"
                  rows={2}
                  maxLength={120}
                  value={draft.shortDescription}
                  onChange={(e) => set("shortDescription", e.target.value)}
                  className="mt-2 w-full rounded-md border border-input bg-white px-3 py-2.5 text-[0.9375rem] outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
                  aria-describedby="product-short-hint"
                />
                <p id="product-short-hint" className={HINT}>
                  One line, not a paragraph.{" "}
                  <span data-numeric>{draft.shortDescription.length}</span> of 120 letters
                  used.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="product-category" className={LABEL}>
                    Category
                  </label>
                  <div className="relative mt-2">
                    <select
                      id="product-category"
                      value={draft.categoryId}
                      onChange={(e) => set("categoryId", e.target.value)}
                      className={cn(FIELD, "appearance-none pr-10")}
                    >
                      <optgroup label="Little — for children">
                        {littleCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Big — for grown-ups">
                        {bigCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                  <p className={HINT}>A product sits in one category.</p>
                </div>

                <div>
                  <span className={LABEL}>Product code</span>
                  <p
                    className="mt-2 flex h-11 items-center rounded-md border border-border bg-paper px-3 font-mono text-[0.875rem]"
                    data-numeric
                  >
                    {product.sku}
                  </p>
                  <p className={HINT}>
                    Set when the product was created. Each colour has its own code below.
                  </p>
                </div>
              </div>

              <fieldset>
                <legend className={LABEL}>Groups it appears in</legend>
                <p className={HINT}>
                  A product can sit in several groups — Back to School and Best Sellers, for
                  example.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {collections.map((c) => {
                    const on = draft.collectionIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 transition-colors",
                          on ? "border-ink bg-paper" : "border-border hover:bg-paper-sunk/50"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) => toggleCollection(c.id, e.target.checked)}
                          className="size-4 shrink-0 accent-ink"
                        />
                        <span className="text-[0.875rem]">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          </AdminCard>

          {/* ---------------- Price ---------------- */}
          <AdminCard
            title="Price"
            description="What you charge, what it was, and what it costs you."
          >
            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label htmlFor="price" className={LABEL}>
                  Selling price
                </label>
                <input
                  id="price"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={50}
                  value={draft.price > 0 ? draft.price : ""}
                  onChange={(e) => set("price", wholeNumber(e.target.value))}
                  className={cn(FIELD, "mt-2")}
                  data-numeric
                  aria-describedby="price-hint"
                />
                <p id="price-hint" className={HINT}>
                  In rupees. {draft.price > 0 ? formatPKR(draft.price) : "Nothing set yet."}
                </p>
              </div>

              <div>
                <label htmlFor="compare-price" className={LABEL}>
                  Was price
                </label>
                <input
                  id="compare-price"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={50}
                  value={draft.compareAtPrice ?? ""}
                  onChange={(e) => set("compareAtPrice", optionalNumber(e.target.value))}
                  className={cn(FIELD, "mt-2")}
                  data-numeric
                  aria-describedby="compare-price-hint"
                />
                <p id="compare-price-hint" className={HINT}>
                  Shown crossed out. Leave empty if this is not on offer.
                </p>
              </div>

              <div>
                <label htmlFor="cost-price" className={cn(LABEL, "flex items-center gap-1.5")}>
                  <Lock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  What it costs you
                </label>
                <input
                  id="cost-price"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={50}
                  value={draft.costPrice ?? ""}
                  onChange={(e) => set("costPrice", optionalNumber(e.target.value))}
                  className={cn(FIELD, "mt-2")}
                  data-numeric
                  aria-describedby="cost-price-hint"
                />
                <p id="cost-price-hint" className={HINT}>
                  Only you ever see this. It is never shown in the shop.
                </p>
              </div>
            </div>

            {draft.compareAtPrice != null && draft.compareAtPrice <= draft.price && (
              <p className="mt-4 flex items-start gap-2 text-[0.8125rem] text-mango-deep">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                The was price needs to be higher than the selling price, otherwise the shop
                shows no saving at all.
              </p>
            )}

            {/* Live profit readout — the number the owner actually runs on. */}
            <div className="mt-5 rounded-md border border-border bg-paper px-4 py-4">
              <p className="text-[0.8125rem] font-medium">What you keep on each sale</p>
              {profit == null || draft.price <= 0 ? (
                <p className={HINT}>
                  Fill in the selling price and what it costs you, and your profit appears
                  here.
                </p>
              ) : (
                <>
                  <p
                    className="font-display mt-1 text-[1.5rem] font-semibold tracking-[-0.02em]"
                    data-numeric
                  >
                    {formatPKR(profit)}
                  </p>
                  <p className={HINT}>
                    That is <span data-numeric>{margin}%</span> of the{" "}
                    <span data-numeric>{formatPKR(draft.price)}</span> selling price.
                    Delivery, packing and returns still come out of this.
                  </p>
                  {profit <= 0 && (
                    <p className="mt-2 flex items-start gap-2 text-[0.8125rem] text-destructive">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      You would lose money on every one you sell. Check the price and the
                      cost before you save.
                    </p>
                  )}
                </>
              )}
            </div>
          </AdminCard>

          {/* ---------------- Photos ---------------- */}
          <AdminCard
            title="Photos"
            description="The first photo is the one customers see everywhere."
          >
            {product.images.length === 0 ? (
              <EmptyState
                icon={ImageIcon}
                title="No photos on this product"
                body="A product cannot go in the shop without at least one photo. Photos are added from the photo library, which opens once picture storage is connected."
              />
            ) : (
              <>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {product.images.map((img, i) => (
                    <li key={img.id}>
                      <div
                        className="relative overflow-hidden rounded-md border border-border"
                        style={{ aspectRatio: "4 / 5", backgroundColor: img.tone ?? "var(--paper-sunk)" }}
                      >
                        <Image
                          src={img.src}
                          alt={img.alt}
                          fill
                          sizes="(min-width: 1024px) 12rem, 40vw"
                          // The main photo is the one the owner looks for, so
                          // it does not wait its turn.
                          loading={i === 0 ? "eager" : "lazy"}
                          fetchPriority={i === 0 ? "high" : "auto"}
                          className="object-cover"
                        />
                        {i === 0 && (
                          <span className="absolute top-2 left-2 rounded-sm bg-ink px-2 py-1 text-[0.6875rem] font-semibold tracking-[0.08em] text-[#f2efe9] uppercase">
                            Main photo
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-[0.8125rem] font-medium">
                        {PHOTO_ROLE_LABEL[img.role]}
                      </p>
                      {img.colorName && (
                        <p className="text-[0.8125rem] text-muted-foreground">{img.colorName}</p>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-5 flex items-start gap-2 rounded-md border border-border bg-paper px-4 py-3 text-[0.8125rem] text-muted-foreground">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>
                    You can look at these but not change them yet. Adding, reordering and
                    removing photos needs the photo library, which opens once picture storage
                    is connected. Everything else on this page saves normally.
                  </span>
                </p>
              </>
            )}
          </AdminCard>

          {/* ---------------- Details ---------------- */}
          <AdminCard
            title="Details"
            description={`The measurements shown on the product page for a ${KIND_LABEL[
              product.kind
            ].toLowerCase()}.`}
          >
            <div className="grid gap-5 sm:grid-cols-2">
              {specKeys.map((key) => {
                const def = SPEC_FIELDS[key];
                const id = `spec-${key}`;

                if (def.control === "yesno") {
                  const on = draft.specs[key] === true;
                  return (
                    <label
                      key={key}
                      htmlFor={id}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-start gap-3 rounded-md border px-3 py-3 transition-colors",
                        on ? "border-ink bg-paper" : "border-border hover:bg-paper-sunk/50"
                      )}
                    >
                      <input
                        id={id}
                        type="checkbox"
                        checked={on}
                        onChange={(e) =>
                          setSpec(key, (e.target.checked || undefined) as ProductSpecs[SpecKey])
                        }
                        className="mt-0.5 size-4 shrink-0 accent-ink"
                      />
                      <span>
                        <span className="block text-[0.875rem] font-medium">{def.label}</span>
                        {def.hint && (
                          <span className="mt-1 block text-[0.8125rem] text-muted-foreground">
                            {def.hint}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                }

                if (def.control === "size") {
                  const dims = draft.specs.dimensionsCm;
                  return (
                    <fieldset key={key} className="sm:col-span-2">
                      <legend className={LABEL}>{def.label}</legend>
                      <div className="mt-2 grid grid-cols-3 gap-3">
                        {(
                          [
                            ["w", "Width"],
                            ["h", "Height"],
                            ["d", "Depth"],
                          ] as const
                        ).map(([axis, axisLabel]) => (
                          <div key={axis}>
                            <label
                              htmlFor={`dimension-${axis}`}
                              className="block text-[0.8125rem] text-muted-foreground"
                            >
                              {axisLabel}
                            </label>
                            <input
                              id={`dimension-${axis}`}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="0.5"
                              value={dims && dims[axis] > 0 ? dims[axis] : ""}
                              onChange={(e) => setDimension(axis, e.target.value)}
                              className={cn(FIELD, "mt-1.5")}
                              data-numeric
                            />
                          </div>
                        ))}
                      </div>
                      <p className={HINT}>{def.hint}</p>
                    </fieldset>
                  );
                }

                const value = draft.specs[key];
                return (
                  <div key={key}>
                    <label htmlFor={id} className={LABEL}>
                      {def.label}
                      {def.suffix ? (
                        <span className="text-muted-foreground"> ({def.suffix})</span>
                      ) : null}
                    </label>
                    <input
                      id={id}
                      type={def.control === "number" ? "number" : "text"}
                      inputMode={def.control === "number" ? "decimal" : undefined}
                      min={def.control === "number" ? 0 : undefined}
                      step={def.step}
                      placeholder={def.placeholder}
                      value={typeof value === "string" || typeof value === "number" ? value : ""}
                      onChange={(e) =>
                        setSpec(
                          key,
                          (def.control === "number"
                            ? optionalNumber(e.target.value)
                            : e.target.value || undefined) as ProductSpecs[SpecKey]
                        )
                      }
                      className={cn(FIELD, "mt-2")}
                      data-numeric={def.control === "number" ? true : undefined}
                    />
                    {def.hint && <p className={HINT}>{def.hint}</p>}
                  </div>
                );
              })}
            </div>
            <p className="mt-5 text-[0.8125rem] text-muted-foreground">
              Leave anything you do not know empty. An empty box is honest; a guessed
              measurement comes back as a return.
            </p>
          </AdminCard>

          {/* ---------------- Features ---------------- */}
          <AdminCard
            title="Good things about it"
            description="Short points shown as a list on the product page."
            actions={
              <button type="button" onClick={addFeature} className={SECONDARY_BTN}>
                <Plus className="size-4" aria-hidden="true" />
                Add a point
              </button>
            }
          >
            {draft.features.length === 0 ? (
              <EmptyState
                icon={Info}
                title="No points yet"
                body="Three or four short points work best — the harness, the base, the bottle pocket. Say what it is and why it matters."
                action={
                  <button type="button" onClick={addFeature} className={PRIMARY_BTN}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add the first one
                  </button>
                }
              />
            ) : (
              <ul className="space-y-4">
                {draft.features.map((f, i) => (
                  <li key={f.id} className="rounded-md border border-border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[0.75rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                        Point <span data-numeric>{i + 1}</span>
                      </span>
                      {confirmRemoveFeature !== f.id && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveFeature(f.id)}
                          aria-label={`Remove point ${i + 1}`}
                          className="-m-2 grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-paper-sunk hover:text-foreground"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 space-y-4">
                      <div>
                        <label htmlFor={`${f.id}-title`} className={LABEL}>
                          Heading
                        </label>
                        <input
                          id={`${f.id}-title`}
                          value={f.title}
                          onChange={(e) => patchFeature(f.id, { title: e.target.value })}
                          placeholder="Padded, shaped harness"
                          className={cn(FIELD, "mt-2")}
                        />
                      </div>
                      <div>
                        <label htmlFor={`${f.id}-description`} className={LABEL}>
                          A sentence about it
                        </label>
                        <textarea
                          id={`${f.id}-description`}
                          rows={2}
                          value={f.description}
                          onChange={(e) => patchFeature(f.id, { description: e.target.value })}
                          placeholder="Contoured straps with a clip across the chest, so the bag stays put when running."
                          className="mt-2 w-full rounded-md border border-input bg-white px-3 py-2.5 text-[0.9375rem] outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
                        />
                      </div>
                    </div>

                    {confirmRemoveFeature === f.id && (
                      <div className="mt-4 rounded-md border border-border bg-paper p-3">
                        <p className="text-[0.875rem] font-medium">Remove this point?</p>
                        <p className={HINT}>
                          It disappears from the product page as soon as you save.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveFeature(null)}
                            className={SECONDARY_BTN}
                          >
                            Keep it
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDraft((d) => ({
                                ...d,
                                features: d.features.filter((x) => x.id !== f.id),
                              }));
                              setConfirmRemoveFeature(null);
                            }}
                            className={DANGER_BTN}
                          >
                            Yes, remove it
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </AdminCard>

          {/* ---------------- Variants ---------------- */}
          <AdminCard
            title="Colours and stock"
            description="Every colour you sell, with its own code, stock count and — if it costs more — its own price."
            actions={
              <button type="button" onClick={addVariant} className={SECONDARY_BTN}>
                <Plus className="size-4" aria-hidden="true" />
                Add a colour
              </button>
            }
          >
            {draft.variants.length === 0 ? (
              <EmptyState
                icon={Palette}
                title="No colours yet"
                body="A product needs at least one colour before anyone can buy it. Add one, give it a code and say how many you have."
                action={
                  <button type="button" onClick={addVariant} className={PRIMARY_BTN}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add the first colour
                  </button>
                }
              />
            ) : (
              /* Rows become stacked cards under md so nothing scrolls sideways
                 on a phone; at md and up they line up as a real table. */
              <table className="w-full border-collapse">
                <caption className="sr-only">
                  Colours for this product, with product code, stock count and price
                </caption>
                <thead className="hidden md:table-header-group">
                  <tr className="border-b border-border">
                    <th className="w-[30%] px-3 py-2 text-left text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                      Colour
                    </th>
                    <th className="w-[22%] px-3 py-2 text-left text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                      Code
                    </th>
                    <th className="w-[16%] px-3 py-2 text-left text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                      In stock
                    </th>
                    <th className="w-[22%] px-3 py-2 text-left text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                      Own price
                    </th>
                    <th className="w-[10%] px-3 py-2 text-right text-[0.75rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="block md:table-row-group">
                  {draft.variants.map((v) => (
                    <Fragment key={v.id}>
                      <tr className="mb-3 block rounded-md border border-border p-4 md:mb-0 md:table-row md:rounded-none md:border-0 md:p-0">
                        <td className="block py-2 align-top md:table-cell md:border-b md:border-border md:px-3 md:py-3">
                          <label htmlFor={`${v.id}-colour`} className={cn(LABEL, "md:sr-only")}>
                            Colour
                          </label>
                          <div className="mt-2 flex items-center gap-2 md:mt-0">
                            <input
                              type="color"
                              value={v.colorHex}
                              onChange={(e) => patchVariant(v.id, { colorHex: e.target.value })}
                              aria-label={`Shade shown for ${v.colorName || "this colour"}`}
                              className="size-11 shrink-0 cursor-pointer rounded-md border border-border bg-white p-1"
                            />
                            <input
                              id={`${v.id}-colour`}
                              value={v.colorName}
                              onChange={(e) => patchVariant(v.id, { colorName: e.target.value })}
                              placeholder="Mango"
                              className={cn(FIELD, "min-w-0")}
                            />
                          </div>
                        </td>

                        <td className="block py-2 align-top md:table-cell md:border-b md:border-border md:px-3 md:py-3">
                          <label htmlFor={`${v.id}-sku`} className={cn(LABEL, "md:sr-only")}>
                            Code
                          </label>
                          <input
                            id={`${v.id}-sku`}
                            value={v.sku}
                            onChange={(e) => patchVariant(v.id, { sku: e.target.value })}
                            className={cn(FIELD, "mt-2 font-mono text-[0.875rem] md:mt-0")}
                            data-numeric
                          />
                        </td>

                        <td className="block py-2 align-top md:table-cell md:border-b md:border-border md:px-3 md:py-3">
                          <label htmlFor={`${v.id}-stock`} className={cn(LABEL, "md:sr-only")}>
                            In stock
                          </label>
                          <input
                            id={`${v.id}-stock`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={1}
                            value={v.stock}
                            onChange={(e) =>
                              patchVariant(v.id, { stock: wholeNumber(e.target.value) })
                            }
                            className={cn(FIELD, "mt-2 md:mt-0")}
                            data-numeric
                          />
                        </td>

                        <td className="block py-2 align-top md:table-cell md:border-b md:border-border md:px-3 md:py-3">
                          <label htmlFor={`${v.id}-price`} className={cn(LABEL, "md:sr-only")}>
                            Own price
                          </label>
                          <input
                            id={`${v.id}-price`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={50}
                            value={v.priceOverride ?? ""}
                            placeholder="Same as above"
                            onChange={(e) =>
                              patchVariant(v.id, { priceOverride: optionalNumber(e.target.value) })
                            }
                            className={cn(FIELD, "mt-2 md:mt-0")}
                            data-numeric
                          />
                        </td>

                        <td className="block py-2 text-right align-top md:table-cell md:border-b md:border-border md:px-3 md:py-3">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveColour(v.id)}
                            aria-label={`Remove ${v.colorName || "this colour"}`}
                            className="ml-auto grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-paper-sunk hover:text-foreground"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>

                      {/* A colour is a real thing the owner has money tied up in,
                          so removing one always offers the safer move first. */}
                      {confirmRemoveColour === v.id && (
                        <tr className="mb-3 block md:mb-0 md:table-row">
                          <td
                            colSpan={5}
                            className="block md:table-cell md:border-b md:border-border md:px-3 md:pb-4"
                          >
                            <div className="rounded-md border border-border bg-paper p-3">
                              <p className="text-[0.875rem] font-medium">
                                Remove {v.colorName || "this colour"}?
                              </p>
                              <p className={HINT}>
                                It disappears from the shop completely. If you have simply run
                                out, setting the stock to 0 is safer — the colour stays and
                                comes back the moment you restock.
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    patchVariant(v.id, { stock: 0 });
                                    setConfirmRemoveColour(null);
                                  }}
                                  className={SECONDARY_BTN}
                                >
                                  Set its stock to 0 instead
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveColour(null)}
                                  className={SECONDARY_BTN}
                                >
                                  Keep it as it is
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDraft((d) => ({
                                      ...d,
                                      variants: d.variants.filter((x) => x.id !== v.id),
                                    }));
                                    setConfirmRemoveColour(null);
                                  }}
                                  className={DANGER_BTN}
                                >
                                  Yes, remove the colour
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </AdminCard>

          {/* ---------------- Inventory ---------------- */}
          <AdminCard
            title="Stock rules"
            description="When to warn you, and what happens when a colour runs out."
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="low-stock" className={LABEL}>
                  Warn me when stock drops to
                </label>
                <input
                  id="low-stock"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={draft.lowStockThreshold}
                  onChange={(e) => set("lowStockThreshold", wholeNumber(e.target.value))}
                  className={cn(FIELD, "mt-2")}
                  data-numeric
                  aria-describedby="low-stock-hint"
                />
                <p id="low-stock-hint" className={HINT}>
                  At this many left, the product appears on your Stock screen and the shop
                  says “Only a few left”.
                </p>
              </div>

              <label
                htmlFor="backorders"
                className={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-md border px-3 py-3 transition-colors sm:mt-7",
                  draft.backordersAllowed
                    ? "border-ink bg-paper"
                    : "border-border hover:bg-paper-sunk/50"
                )}
              >
                <input
                  id="backorders"
                  type="checkbox"
                  checked={draft.backordersAllowed}
                  onChange={(e) => set("backordersAllowed", e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-ink"
                />
                <span>
                  <span className="block text-[0.875rem] font-medium">
                    Let people order when it has run out
                  </span>
                  <span className="mt-1 block text-[0.8125rem] text-muted-foreground">
                    They pay now and wait for your next delivery. Only tick this if you are
                    sure more is coming.
                  </span>
                </span>
              </label>
            </div>

            <p className="mt-5 rounded-md border border-border bg-paper px-4 py-3 text-[0.875rem]">
              Across every colour you have{" "}
              <span className="font-medium" data-numeric>
                {stockNow}
              </span>{" "}
              {stockNow === 1 ? "piece" : "pieces"} in stock right now.
            </p>
          </AdminCard>
        </div>

        {/* ============================================================ */}
        {/* Side column                                                  */}
        {/* ============================================================ */}
        <aside className="space-y-6 max-lg:order-first lg:sticky lg:top-8">
          <AdminCard title="Where this shows">
            <fieldset>
              <legend className="sr-only">Where this product shows</legend>
              <div className="space-y-2">
                {STATUS_CHOICES.map((choice) => {
                  const blocked = choice.id === "published" && !canPublish;
                  const on = draft.status === choice.id;
                  return (
                    <label
                      key={choice.id}
                      className={cn(
                        "flex min-h-11 items-start gap-3 rounded-md border px-3 py-3 transition-colors",
                        on ? "border-ink bg-paper" : "border-border",
                        blocked
                          ? "cursor-not-allowed opacity-55"
                          : "cursor-pointer hover:bg-paper-sunk/50"
                      )}
                    >
                      <input
                        type="radio"
                        name="product-status"
                        value={choice.id}
                        checked={on}
                        disabled={blocked}
                        onChange={() => set("status", choice.id)}
                        className="mt-0.5 size-4 shrink-0 accent-ink"
                        aria-describedby={blocked ? "publish-blockers" : undefined}
                      />
                      <span>
                        <span className="block text-[0.875rem] font-medium">{choice.label}</span>
                        <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
                          {choice.body}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {!canPublish && (
              <div
                id="publish-blockers"
                className="mt-4 rounded-md border border-mango-deep/35 bg-mango/10 p-3"
              >
                <p className="flex items-center gap-2 text-[0.8125rem] font-medium">
                  <TriangleAlert className="size-4 shrink-0 text-mango-deep" aria-hidden="true" />
                  Before it can go in the shop
                </p>
                <ul className="mt-2 space-y-1 pl-6 text-[0.8125rem] text-muted-foreground">
                  {publishBlockers.map((b) => (
                    <li key={b} className="list-disc">
                      Add {b}.
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Zero stock is a warning, never a block — the owner may well be
                listing something that is on its way. */}
            {stockNow === 0 && (
              <div className="mt-4 rounded-md border border-border bg-paper p-3">
                <p className="text-[0.8125rem] font-medium">Nothing in stock right now</p>
                <p className="mt-1 text-[0.8125rem] text-muted-foreground">
                  {draft.backordersAllowed
                    ? "It will show as Out of stock, but people can still order it because you allow orders when stock runs out."
                    : "You can still keep it in the shop. It will show as Out of stock and the buy button will be off until you add stock."}
                </p>
              </div>
            )}
          </AdminCard>

          <AdminCard title="At a glance">
            <dl className="space-y-3 text-[0.875rem]">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Kind</dt>
                <dd className="text-right">{KIND_LABEL[product.kind]}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Colours</dt>
                <dd data-numeric>{draft.variants.length}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Photos</dt>
                <dd data-numeric>{product.images.length}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">In stock</dt>
                <dd data-numeric>{stockNow}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Selling price</dt>
                <dd data-numeric>
                  {draft.price > 0 ? formatPKR(draft.price) : "Not set"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 border-t border-border pt-4 text-[0.8125rem] text-muted-foreground">
              Saving keeps your changes while the shop is running, but they are not stored
              permanently yet — that arrives with the database. Nothing you do here can break
              the shop.
            </p>
          </AdminCard>
        </aside>
      </div>

      {/* ============================================================ */}
      {/* Save bar — only ever appears once something has changed        */}
      {/* ============================================================ */}
      {dirty && (
        <>
          {/* Keeps the last card clear of the bar. */}
          <div className="h-28" aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white shadow-[0_-8px_24px_rgba(18,22,28,0.10)] lg:left-[16rem]">
            <div className="mx-auto flex max-w-[80rem] flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between md:px-8">
              <p className="text-[0.875rem]">
                <span className="font-medium">You have unsaved changes.</span>{" "}
                <span className="text-muted-foreground">
                  Nothing is kept until you save.
                </span>
              </p>

              {confirmDiscard ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[0.875rem]">Throw your changes away?</p>
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className={SECONDARY_BTN}
                  >
                    Keep editing
                  </button>
                  <button type="button" onClick={discard} className={DANGER_BTN}>
                    Yes, throw them away
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(true)}
                    className={SECONDARY_BTN}
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={save}
                    disabled={pending || publishBlocked}
                    aria-describedby={publishBlocked ? "save-blocked" : undefined}
                    className={PRIMARY_BTN}
                  >
                    {pending ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        Saving…
                      </>
                    ) : (
                      "Save changes"
                    )}
                  </button>
                </div>
              )}
            </div>

            {publishBlocked && (
              <p
                id="save-blocked"
                className="border-t border-border bg-mango/10 px-4 py-2.5 text-[0.8125rem] md:px-8"
              >
                This product is set to show in the shop, and a product in the shop needs{" "}
                {publishBlockers.join(" and ")}. Add that, or choose Hidden, and you can
                save.
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
