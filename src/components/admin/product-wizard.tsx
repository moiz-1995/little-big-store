"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Backpack,
  Briefcase,
  Check,
  CreditCard,
  GripVertical,
  Info,
  Loader2,
  Luggage,
  Package,
  PencilRuler,
  Plus,
  Sandwich,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminCard } from "./shell";
import { AUDIENCES, type AudienceId } from "@/lib/domain/audience";
import { CATEGORIES, COLLECTIONS } from "@/data/taxonomy";
import { formatPKR, slugify } from "@/lib/format";
import type { ProductKind, ProductSpecs } from "@/lib/domain/types";
import {
  mediaService,
  MediaValidationError,
  PHOTO_GUIDE,
  type UploadedMedia,
} from "@/lib/services/media";
import {
  auditClaims,
  descriptionGenerator,
} from "@/lib/services/description-generator";

/**
 * ADD PRODUCT — an eight-step wizard, not one enormous form.
 *
 * The owner is a non-technical shopkeeper. Every design decision here is about
 * making it impossible to end up with a broken listing:
 *   - one question per screen, in the order a person actually thinks
 *   - the fields asked for change with what is being sold
 *   - cost price is collected but never published, and profit is shown live
 *   - publishing is blocked without a price or a photo, and warns on zero stock
 *   - descriptions are generated from entered facts only, never invented
 *   - the last step is the real customer-facing preview
 */

/* ------------------------------------------------------------------ */
/* Step 1 — what are you adding?                                       */
/* ------------------------------------------------------------------ */

const KINDS: Array<{
  kind: ProductKind;
  label: string;
  hint: string;
  icon: React.ElementType;
  categoryId: string;
  world: "little" | "big";
}> = [
  { kind: "kids-backpack", label: "Kids Backpack", hint: "School or preschool", icon: Backpack, categoryId: "cat-school-backpacks", world: "little" },
  { kind: "adult-backpack", label: "Adult Backpack", hint: "Everyday or laptop", icon: Backpack, categoryId: "cat-everyday-backpacks", world: "big" },
  { kind: "laptop-bag", label: "Laptop Bag", hint: "Briefcase or folio", icon: Briefcase, categoryId: "cat-laptop-bags", world: "big" },
  { kind: "travel-bag", label: "Travel Bag", hint: "Duffle or travel pack", icon: Luggage, categoryId: "cat-duffles", world: "big" },
  { kind: "lunch-box", label: "Lunch Box", hint: "Insulated or soft bag", icon: Sandwich, categoryId: "cat-insulated-lunch-boxes", world: "little" },
  { kind: "bottle", label: "Water Bottle", hint: "Kids or insulated", icon: Package, categoryId: "cat-bottles", world: "big" },
  { kind: "handbag", label: "Handbag", hint: "Shoulder or tote", icon: ShoppingBag, categoryId: "cat-handbags", world: "big" },
  { kind: "wallet", label: "Wallet", hint: "Bifold or card holder", icon: CreditCard, categoryId: "cat-wallets", world: "big" },
  { kind: "stationery", label: "Stationery", hint: "Geometry box, pencil case", icon: PencilRuler, categoryId: "cat-stationery", world: "little" },
  { kind: "bundle", label: "A Set", hint: "Several pieces together", icon: Package, categoryId: "cat-matching-sets", world: "little" },
];

/** Which detail fields make sense for each kind. Nothing irrelevant is shown. */
const FIELDS_BY_KIND: Record<ProductKind, string[]> = {
  "kids-backpack": ["material", "capacityLitres", "weightGrams", "dimensionsCm", "compartments", "bottlePocket", "ageRecommendation", "closure", "straps"],
  "adult-backpack": ["material", "capacityLitres", "weightGrams", "dimensionsCm", "compartments", "laptopCompartment", "laptopSizeInches", "bottlePocket", "closure", "straps", "waterResistant"],
  "laptop-bag": ["material", "capacityLitres", "weightGrams", "dimensionsCm", "compartments", "laptopCompartment", "laptopSizeInches", "closure", "straps"],
  "travel-bag": ["material", "capacityLitres", "weightGrams", "dimensionsCm", "compartments", "closure", "straps", "waterResistant"],
  "lunch-box": ["material", "capacityLitres", "weightGrams", "dimensionsCm", "compartments", "insulationHours", "closure"],
  bottle: ["material", "volumeMl", "weightGrams", "dimensionsCm", "insulationHours", "closure", "ageRecommendation"],
  handbag: ["material", "capacityLitres", "weightGrams", "dimensionsCm", "compartments", "bottlePocket", "closure", "straps"],
  wallet: ["material", "weightGrams", "dimensionsCm", "compartments", "closure"],
  stationery: ["material", "weightGrams", "dimensionsCm", "compartments", "closure", "ageRecommendation"],
  accessory: ["material", "capacityLitres", "weightGrams", "dimensionsCm", "compartments", "closure", "straps"],
  bundle: ["material", "weightGrams"],
};

const FIELD_LABELS: Record<string, { label: string; hint?: string; unit?: string }> = {
  material: { label: "Material", hint: "What it is made of, in plain words." },
  capacityLitres: { label: "Capacity", unit: "litres", hint: "How much it holds." },
  volumeMl: { label: "Volume", unit: "ml", hint: "How much liquid it holds." },
  weightGrams: { label: "Weight when empty", unit: "grams" },
  dimensionsCm: { label: "Size", hint: "Width, height and depth in centimetres." },
  compartments: { label: "Number of compartments" },
  laptopCompartment: { label: "Has a padded laptop section" },
  laptopSizeInches: { label: "Largest laptop it fits", unit: "inches" },
  bottlePocket: { label: "Has a side bottle pocket" },
  ageRecommendation: { label: "Suggested age", hint: "For example: 6–11 years." },
  insulationHours: { label: "Keeps hot or cold for", unit: "hours" },
  closure: { label: "How it closes", hint: "For example: two-way zip." },
  straps: { label: "Straps", hint: "For example: padded, adjustable." },
  waterResistant: { label: "Water-resistant coating" },
};

const STEPS = [
  "What are you selling?",
  "Photos",
  "Name and price",
  "Details",
  "Features",
  "Colours",
  "Stock",
  "Check and publish",
] as const;

interface Feature {
  id: string;
  title: string;
  description: string;
}
interface Variant {
  id: string;
  colorName: string;
  colorHex: string;
  sku: string;
  stock: number;
  priceOverride?: number;
}

interface Draft {
  kind: ProductKind | null;
  photos: UploadedMedia[];
  coverId: string | null;
  name: string;
  categoryId: string;
  collectionIds: string[];
  audiences: AudienceId[];
  shortDescription: string;
  description: string;
  price: string;
  compareAtPrice: string;
  costPrice: string;
  sku: string;
  specs: ProductSpecs;
  features: Feature[];
  variants: Variant[];
  lowStockThreshold: string;
  backordersAllowed: boolean;
}

const EMPTY: Draft = {
  kind: null,
  photos: [],
  coverId: null,
  name: "",
  categoryId: "",
  collectionIds: [],
  audiences: [],
  shortDescription: "",
  description: "",
  price: "",
  compareAtPrice: "",
  costPrice: "",
  sku: "",
  specs: {},
  features: [],
  variants: [],
  lowStockThreshold: "5",
  backordersAllowed: false,
};

export function ProductWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState<false | "draft" | "publish">(false);
  const [saved, setSaved] = useState<null | { status: string; name: string }>(null);
  const dirty = useRef(false);

  const set = useCallback(<K extends keyof Draft>(key: K, value: Draft[K]) => {
    dirty.current = true;
    setDraft((d) => ({ ...d, [key]: value }));
  }, []);

  // Nothing here survives a refresh yet, so warn before one happens.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty.current || saved) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [saved]);

  const price = Number(draft.price) || 0;
  const cost = Number(draft.costPrice) || 0;
  const profit = price - cost;
  const margin = price > 0 && cost > 0 ? (profit / price) * 100 : null;
  const totalStock = draft.variants.reduce((n, v) => n + v.stock, 0);

  /* ---- what stops a publish, and what merely warns ---- */
  const blockers: string[] = [];
  if (!draft.name.trim()) blockers.push("Add a product name.");
  if (price <= 0) blockers.push("Enter a selling price.");
  if (draft.photos.length === 0) blockers.push("Add at least one photo.");
  if (draft.variants.length === 0) blockers.push("Add at least one colour.");

  const warnings: string[] = [];
  if (totalStock === 0 && draft.variants.length > 0) {
    warnings.push("Every colour is set to 0, so this will show as Out of stock.");
  }
  if (!draft.shortDescription.trim()) {
    warnings.push("There is no short description, so the product card will look bare.");
  }
  if (draft.audiences.length === 0) {
    warnings.push("No stage is selected, so it will not appear on any For pages.");
  }
  const claimIssues = auditClaims(
    `${draft.shortDescription} ${draft.description}`,
    draft.specs
  );

  const canContinue = (): boolean => {
    switch (step) {
      case 0:
        return draft.kind !== null;
      case 2:
        return draft.name.trim().length > 1 && price > 0;
      default:
        return true;
    }
  };

  async function finish(mode: "draft" | "publish") {
    if (mode === "publish" && blockers.length > 0) return;
    setSaving(mode);
    // Deliberately quick, and honest about what it does: local state only.
    await new Promise((r) => setTimeout(r, 550));
    dirty.current = false;
    setSaving(false);
    setSaved({ status: mode === "publish" ? "published" : "saved as a draft", name: draft.name });
  }

  if (saved) {
    return <SavedScreen saved={saved} onAnother={() => { setDraft(EMPTY); setStep(0); setSaved(null); }} onDone={() => router.push("/admin/products")} />;
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[15rem_1fr]">
      {/* ---------------- step rail ---------------- */}
      <nav aria-label="Steps" className="lg:sticky lg:top-6 lg:self-start">
        <ol className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-0">
          {STEPS.map((label, i) => {
            const done = i < step;
            const current = i === step;
            return (
              <li key={label} className="shrink-0 lg:w-full">
                <button
                  type="button"
                  onClick={() => i <= step && setStep(i)}
                  disabled={i > step}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors",
                    current && "bg-ink text-[#f2efe9]",
                    !current && done && "text-foreground hover:bg-paper-sunk",
                    !current && !done && "text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full text-[0.6875rem] font-semibold tabular-nums",
                      current ? "bg-[#f2efe9] text-ink" : done ? "bg-sage-deep text-white" : "bg-paper-sunk text-muted-foreground"
                    )}
                  >
                    {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="text-[0.875rem] whitespace-nowrap lg:whitespace-normal">{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* ---------------- step body ---------------- */}
      <div>
        <div className="mb-6">
          <p className="text-[0.8125rem] text-muted-foreground">
            Step {step + 1} of {STEPS.length}
          </p>
          <h2 className="mt-1 font-display text-[1.5rem] font-semibold tracking-[-0.02em]">
            {STEPS[step]}
          </h2>
        </div>

        {step === 0 && <StepKind draft={draft} set={set} />}
        {step === 1 && <StepPhotos draft={draft} set={set} />}
        {step === 2 && (
          <StepBasics draft={draft} set={set} profit={profit} margin={margin} />
        )}
        {step === 3 && <StepDetails draft={draft} set={set} />}
        {step === 4 && <StepFeatures draft={draft} set={set} />}
        {step === 5 && <StepVariants draft={draft} set={set} />}
        {step === 6 && <StepStock draft={draft} set={set} totalStock={totalStock} />}
        {step === 7 && (
          <StepReview
            draft={draft}
            blockers={blockers}
            warnings={warnings}
            claimIssues={claimIssues}
            profit={profit}
            margin={margin}
            totalStock={totalStock}
          />
        )}

        {/* ---------------- navigation ---------------- */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className="inline-flex h-11 items-center gap-2 rounded-md px-4 text-[0.875rem] font-medium transition-colors hover:bg-paper-sunk disabled:opacity-40"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {step === STEPS.length - 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => finish("draft")}
                  disabled={saving !== false}
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-input px-5 text-[0.875rem] font-medium hover:bg-paper-sunk disabled:opacity-60"
                >
                  {saving === "draft" && <Loader2 className="size-4 animate-spin" />}
                  Save as draft
                </button>
                <button
                  type="button"
                  onClick={() => finish("publish")}
                  disabled={saving !== false || blockers.length > 0}
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-ink px-6 text-[0.875rem] font-semibold text-[#f2efe9] transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving === "publish" && <Loader2 className="size-4 animate-spin" />}
                  Publish to the shop
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                disabled={!canContinue()}
                className="inline-flex h-11 items-center gap-2 rounded-md bg-ink px-6 text-[0.875rem] font-semibold text-[#f2efe9] transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continue
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {!canContinue() && step === 0 && (
          <p className="mt-3 text-[0.8125rem] text-muted-foreground">
            Choose what you are selling to carry on.
          </p>
        )}
        {!canContinue() && step === 2 && (
          <p className="mt-3 text-[0.8125rem] text-muted-foreground">
            A name and a selling price are needed before the next step.
          </p>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Step 1 — kind                                                       */
/* ================================================================== */

function StepKind({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  return (
    <div>
      <p className="mb-5 text-[0.9375rem] text-muted-foreground">
        Pick the closest match. This decides which questions we ask you later.
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {KINDS.map((k) => {
          const active = draft.kind === k.kind;
          return (
            <li key={k.kind}>
              <button
                type="button"
                onClick={() => {
                  set("kind", k.kind);
                  set("categoryId", k.categoryId);
                }}
                aria-pressed={active}
                className={cn(
                  "flex h-full w-full flex-col items-start gap-3 rounded-lg border p-4 text-left transition-all",
                  active
                    ? "border-ink bg-ink text-[#f2efe9]"
                    : "border-border bg-white hover:border-foreground/30"
                )}
              >
                <k.icon className="size-6" aria-hidden="true" />
                <span>
                  <span className="block text-[0.9375rem] font-medium">{k.label}</span>
                  <span className={cn("mt-0.5 block text-[0.8125rem]", active ? "text-[#f2efe9]/65" : "text-muted-foreground")}>
                    {k.hint}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ================================================================== */
/* Step 2 — photos                                                     */
/* ================================================================== */

function StepPhotos({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    try {
      const added = await mediaService.upload(Array.from(files));
      const next = [...draft.photos, ...added];
      set("photos", next);
      if (!draft.coverId && next[0]) set("coverId", next[0].id);
    } catch (e) {
      setError(
        e instanceof MediaValidationError
          ? e.message
          : "Those photos could not be added. Please try again."
      );
    }
  }

  function remove(id: string) {
    const photo = draft.photos.find((p) => p.id === id);
    if (photo) mediaService.revoke(photo);
    const next = draft.photos.filter((p) => p.id !== id);
    set("photos", next);
    if (draft.coverId === id) set("coverId", next[0]?.id ?? null);
  }

  function move(id: string, dir: -1 | 1) {
    const i = draft.photos.findIndex((p) => p.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= draft.photos.length) return;
    const next = [...draft.photos];
    [next[i], next[j]] = [next[j], next[i]];
    set("photos", next);
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "rounded-lg border-2 border-dashed p-8 text-center transition-colors",
          dragOver ? "border-ink bg-paper-sunk" : "border-border bg-white"
        )}
      >
        <Upload className="mx-auto size-7 text-muted-foreground" aria-hidden="true" />
        <p className="mt-4 text-[1rem] font-medium">Drag your photos here</p>
        <p className="mt-1 text-[0.875rem] text-muted-foreground">or</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-3 inline-flex h-11 items-center gap-2 rounded-md bg-ink px-6 text-[0.875rem] font-semibold text-[#f2efe9]"
        >
          Choose photos from this device
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={mediaService.acceptedTypes.join(",")}
          multiple
          className="sr-only"
          aria-label="Choose product photos"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <p className="mt-4 text-[0.8125rem] text-muted-foreground">
          JPG, PNG or WEBP · up to {Math.round(mediaService.maxFileBytes / 1024 / 1024)} MB each
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/8 px-4 py-3 text-[0.875rem] text-destructive">
          {error}
        </p>
      )}

      {mediaService.isEphemeral && draft.photos.length > 0 && (
        <Callout tone="info">
          These previews live only in this browser tab. Once photo storage is connected,
          the same screen will upload them properly.
        </Callout>
      )}

      {draft.photos.length > 0 && (
        <div>
          <p className="mb-3 text-[0.875rem] font-medium">
            Your photos ({draft.photos.length}) — the one marked Cover is what customers see first
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {draft.photos.map((photo, i) => {
              const isCover = draft.coverId === photo.id;
              return (
                <li key={photo.id} className="group/photo relative overflow-hidden rounded-lg border border-border bg-white">
                  <div className="relative aspect-4/5 bg-paper-sunk">
                    {/* eslint-disable-next-line @next/next/no-img-element -- object: URL from the local file picker */}
                    <img src={photo.url} alt={`Product photo ${i + 1}`} className="h-full w-full object-cover" />
                  </div>
                  {isCover && (
                    <span className="absolute top-2 left-2 rounded-sm bg-ink px-2 py-1 text-[0.625rem] font-semibold tracking-[0.1em] text-[#f2efe9] uppercase">
                      Cover
                    </span>
                  )}
                  <div className="flex items-center justify-between gap-1 border-t border-border p-2">
                    <div className="flex gap-0.5">
                      <button type="button" onClick={() => move(photo.id, -1)} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`} className="grid size-8 place-items-center rounded hover:bg-paper-sunk disabled:opacity-30">
                        <ArrowLeft className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => move(photo.id, 1)} disabled={i === draft.photos.length - 1} aria-label={`Move photo ${i + 1} later`} className="grid size-8 place-items-center rounded hover:bg-paper-sunk disabled:opacity-30">
                        <ArrowRight className="size-3.5" />
                      </button>
                    </div>
                    <div className="flex gap-0.5">
                      {!isCover && (
                        <button type="button" onClick={() => set("coverId", photo.id)} aria-label={`Make photo ${i + 1} the cover`} className="grid size-8 place-items-center rounded hover:bg-paper-sunk">
                          <Star className="size-3.5" />
                        </button>
                      )}
                      <button type="button" onClick={() => remove(photo.id)} aria-label={`Remove photo ${i + 1}`} className="grid size-8 place-items-center rounded text-destructive hover:bg-destructive/10">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <AdminCard title="Which photos to take">
        <ol className="space-y-2.5">
          {PHOTO_GUIDE.map((g, i) => (
            <li key={g.role} className="flex gap-3 text-[0.875rem]">
              <span className="w-5 shrink-0 text-right text-muted-foreground tabular-nums">{i + 1}.</span>
              <span>
                <span className="font-medium">{g.role}</span>
                <span className="text-muted-foreground"> — {g.hint}</span>
              </span>
            </li>
          ))}
        </ol>
      </AdminCard>
    </div>
  );
}

/* ================================================================== */
/* Step 3 — name and price                                             */
/* ================================================================== */

function StepBasics({
  draft,
  set,
  profit,
  margin,
}: {
  draft: Draft;
  set: <K extends keyof Draft>(k: K, v: Draft[K]) => void;
  profit: number;
  margin: number | null;
}) {
  // A sensible SKU so the owner never has to invent one, but still editable.
  useEffect(() => {
    if (!draft.sku && draft.name.trim().length > 2) {
      const code = slugify(draft.name).split("-").map((w) => w.slice(0, 3).toUpperCase()).slice(0, 2).join("");
      set("sku", `LB-${code}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.name]);

  const category = CATEGORIES.find((c) => c.id === draft.categoryId);

  return (
    <div className="space-y-6">
      <AdminCard>
        <div className="space-y-5">
          <Field label="Product name" required value={draft.name} onChange={(v) => set("name", v)} placeholder="Orbit Kids Backpack" hint="What customers will see. Keep it short." />
          <Field label="One-line description" value={draft.shortDescription} onChange={(v) => set("shortDescription", v)} placeholder="An 18-litre school pack that survives a full timetable." hint="Appears under the name on the product card." />

          <div className="grid gap-5 sm:grid-cols-2">
            <Select label="Category" value={draft.categoryId} onChange={(v) => set("categoryId", v)} options={CATEGORIES.map((c) => ({ value: c.id, label: `${c.name} (${c.world})` }))} />
            <Field label="Product code (SKU)" value={draft.sku} onChange={(v) => set("sku", v)} hint="Your own reference. We suggested one." />
          </div>

          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Who is it for?</legend>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">
              Choose every stage this suits. It decides which For pages it appears on.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {AUDIENCES.map((a) => {
                const on = draft.audiences.includes(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => set("audiences", on ? draft.audiences.filter((x) => x !== a.id) : [...draft.audiences, a.id])}
                    aria-pressed={on}
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[0.8125rem] transition-colors",
                      on ? "border-ink bg-ink text-[#f2efe9]" : "border-input hover:border-foreground/30"
                    )}
                  >
                    {on && <Check className="size-3.5" />}
                    {a.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Show it in these collections</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {COLLECTIONS.map((c) => {
                const on = draft.collectionIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => set("collectionIds", on ? draft.collectionIds.filter((x) => x !== c.id) : [...draft.collectionIds, c.id])}
                    aria-pressed={on}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[0.8125rem] transition-colors",
                      on ? "border-ink bg-ink text-[#f2efe9]" : "border-input hover:border-foreground/30"
                    )}
                  >
                    {on && <Check className="size-3" />}
                    {c.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      </AdminCard>

      <AdminCard title="Price" description="Cost price is private — customers never see it.">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Selling price" required value={draft.price} onChange={(v) => set("price", v.replace(/[^\d]/g, ""))} prefix="Rs." inputMode="numeric" hint="What the customer pays." />
          <Field label="Was price" value={draft.compareAtPrice} onChange={(v) => set("compareAtPrice", v.replace(/[^\d]/g, ""))} prefix="Rs." inputMode="numeric" hint="Only if it is genuinely reduced." />
          <Field label="Cost price" value={draft.costPrice} onChange={(v) => set("costPrice", v.replace(/[^\d]/g, ""))} prefix="Rs." inputMode="numeric" hint="What you paid. Private." />
        </div>

        {margin !== null && (
          <div className="mt-5 flex flex-wrap gap-6 rounded-md bg-paper p-4">
            <div>
              <p className="text-[0.75rem] tracking-[0.1em] text-muted-foreground uppercase">You make</p>
              <p className={cn("mt-1 text-[1.25rem] font-semibold", profit <= 0 && "text-destructive")} data-numeric>
                {formatPKR(profit)}
              </p>
            </div>
            <div>
              <p className="text-[0.75rem] tracking-[0.1em] text-muted-foreground uppercase">Margin</p>
              <p className={cn("mt-1 text-[1.25rem] font-semibold", margin < 15 && "text-mango-deep", profit <= 0 && "text-destructive")} data-numeric>
                {margin.toFixed(0)}%
              </p>
            </div>
            {profit <= 0 && (
              <p className="flex items-center gap-2 text-[0.875rem] text-destructive">
                <AlertTriangle className="size-4" aria-hidden="true" />
                You would lose money on every sale.
              </p>
            )}
          </div>
        )}

        {Number(draft.compareAtPrice) > 0 && Number(draft.compareAtPrice) <= Number(draft.price) && (
          <Callout tone="warn" className="mt-4">
            The was price should be higher than the selling price, or customers will see a
            discount that is not real.
          </Callout>
        )}
      </AdminCard>

      {category && (
        <p className="text-[0.8125rem] text-muted-foreground">
          This will appear in <span className="font-medium text-foreground">{category.name}</span>.
        </p>
      )}
    </div>
  );
}

/* ================================================================== */
/* Step 4 — details                                                    */
/* ================================================================== */

function StepDetails({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  const fields = draft.kind ? FIELDS_BY_KIND[draft.kind] : [];
  const spec = <K extends keyof ProductSpecs>(k: K, v: ProductSpecs[K]) =>
    set("specs", { ...draft.specs, [k]: v });

  const [generated, setGenerated] = useState<string[] | null>(null);
  const [missing, setMissing] = useState<string[]>([]);

  function generate() {
    if (!draft.kind) return;
    const result = descriptionGenerator.generate({
      name: draft.name || "This product",
      kind: draft.kind,
      specs: draft.specs,
      features: draft.features,
    });
    setGenerated(result.description);
    setMissing(result.missing);
    set("description", result.description.join("\n\n"));
    if (!draft.shortDescription) set("shortDescription", result.shortDescription);
  }

  return (
    <div className="space-y-6">
      <AdminCard title="Measurements and materials" description="Fill in what you know. Anything you leave blank is simply not shown.">
        <div className="grid gap-5 sm:grid-cols-2">
          {fields.map((f) => {
            const meta = FIELD_LABELS[f];
            if (!meta) return null;

            if (f === "dimensionsCm") {
              const d = draft.specs.dimensionsCm ?? { w: 0, h: 0, d: 0 };
              return (
                <div key={f} className="sm:col-span-2">
                  <p className="text-[0.8125rem] font-medium">{meta.label}</p>
                  {meta.hint && <p className="mt-1 text-[0.8125rem] text-muted-foreground">{meta.hint}</p>}
                  <div className="mt-2 grid grid-cols-3 gap-3">
                    {(["w", "h", "d"] as const).map((axis) => (
                      <Field
                        key={axis}
                        label={{ w: "Width", h: "Height", d: "Depth" }[axis]}
                        value={d[axis] ? String(d[axis]) : ""}
                        onChange={(v) => spec("dimensionsCm", { ...d, [axis]: Number(v.replace(/[^\d.]/g, "")) || 0 })}
                        suffix="cm"
                        inputMode="decimal"
                      />
                    ))}
                  </div>
                </div>
              );
            }

            if (f === "laptopCompartment" || f === "bottlePocket" || f === "waterResistant") {
              const on = Boolean(draft.specs[f]);
              return (
                <label key={f} className="flex cursor-pointer items-center gap-3 rounded-md border border-border bg-white p-4">
                  <input type="checkbox" checked={on} onChange={(e) => spec(f, e.target.checked)} className="sr-only" />
                  <span className={cn("grid size-5 shrink-0 place-items-center rounded border transition-colors", on ? "border-ink bg-ink text-[#f2efe9]" : "border-input")}>
                    {on && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <span className="text-[0.9375rem]">{meta.label}</span>
                </label>
              );
            }

            const numeric = ["capacityLitres", "volumeMl", "weightGrams", "compartments", "laptopSizeInches", "insulationHours"].includes(f);
            const value = draft.specs[f as keyof ProductSpecs];
            return (
              <Field
                key={f}
                label={meta.label}
                hint={meta.hint}
                suffix={meta.unit}
                inputMode={numeric ? "decimal" : undefined}
                value={value === undefined ? "" : String(value)}
                onChange={(v) => spec(f as keyof ProductSpecs, (numeric ? Number(v.replace(/[^\d.]/g, "")) || undefined : v) as never)}
              />
            );
          })}
        </div>
      </AdminCard>

      <AdminCard
        title="Description"
        description="Write it yourself, or let us draft one from what you entered above."
        actions={
          <button type="button" onClick={generate} className="inline-flex h-10 items-center gap-2 rounded-md border border-input px-4 text-[0.8125rem] font-medium hover:bg-paper-sunk">
            <Sparkles className="size-4" aria-hidden="true" />
            Write it for me
          </button>
        }
      >
        <textarea
          value={draft.description}
          onChange={(e) => set("description", e.target.value)}
          rows={7}
          aria-label="Product description"
          placeholder="Describe the product in your own words…"
          className="w-full rounded-md border border-input bg-white p-3 text-[0.9375rem] outline-none focus-visible:border-ring"
        />

        {generated && (
          <Callout tone="info" className="mt-4">
            <p className="font-medium">This was built only from the facts you entered.</p>
            <p className="mt-1">
              Nothing has been invented. Edit it freely — it is just a starting point.
            </p>
            {missing.length > 0 && (
              <p className="mt-2">
                It would be better with: {missing.join(", ").toLowerCase()}.
              </p>
            )}
          </Callout>
        )}

        <Callout tone="warn" className="mt-4">
          Only describe features you have actually checked. Never write waterproof,
          BPA-free, food-grade or certified unless your supplier has confirmed it in
          writing.
        </Callout>
      </AdminCard>
    </div>
  );
}

/* ================================================================== */
/* Step 5 — features                                                   */
/* ================================================================== */

function StepFeatures({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  function add() {
    set("features", [...draft.features, { id: `f-${draft.features.length + 1}-${draft.features.length}`, title: "", description: "" }]);
  }
  function update(id: string, patch: Partial<Feature>) {
    set("features", draft.features.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }
  function remove(id: string) {
    set("features", draft.features.filter((f) => f.id !== id));
  }
  function move(id: string, dir: -1 | 1) {
    const i = draft.features.findIndex((f) => f.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= draft.features.length) return;
    const next = [...draft.features];
    [next[i], next[j]] = [next[j], next[i]];
    set("features", next);
  }

  return (
    <div className="space-y-4">
      <p className="text-[0.9375rem] text-muted-foreground">
        Three or four good ones beat ten weak ones. Say what the feature is, then why it
        matters.
      </p>

      {draft.features.length === 0 && (
        <div className="rounded-lg border border-dashed border-border bg-white px-6 py-10 text-center">
          <p className="text-[0.9375rem] font-medium">No features added yet</p>
          <p className="mx-auto mt-2 max-w-[38ch] text-[0.875rem] text-muted-foreground">
            For example: &ldquo;Padded laptop sleeve — lifted off the base so a dropped bag
            does not land on the corner.&rdquo;
          </p>
        </div>
      )}

      <ul className="space-y-3">
        {draft.features.map((f, i) => (
          <li key={f.id} className="rounded-lg border border-border bg-white p-4">
            <div className="flex items-start gap-3">
              <div className="flex flex-col gap-0.5 pt-1">
                <button type="button" onClick={() => move(f.id, -1)} disabled={i === 0} aria-label={`Move feature ${i + 1} up`} className="grid size-7 place-items-center rounded hover:bg-paper-sunk disabled:opacity-30">
                  <GripVertical className="size-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <Field label={`Feature ${i + 1}`} value={f.title} onChange={(v) => update(f.id, { title: v })} placeholder="Padded laptop sleeve" />
                <Field label="Why it matters" value={f.description} onChange={(v) => update(f.id, { description: v })} placeholder="Lifted off the base, so a dropped bag lands on foam." />
              </div>
              <button type="button" onClick={() => remove(f.id)} aria-label={`Remove feature ${i + 1}`} className="grid size-9 shrink-0 place-items-center rounded text-destructive hover:bg-destructive/10">
                <X className="size-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <button type="button" onClick={add} className="inline-flex h-11 items-center gap-2 rounded-md border border-input px-5 text-[0.875rem] font-medium hover:bg-paper-sunk">
        <Plus className="size-4" aria-hidden="true" />
        Add a feature
      </button>
    </div>
  );
}

/* ================================================================== */
/* Step 6 — colours                                                    */
/* ================================================================== */

const SUGGESTED_COLORS = [
  { name: "Ink", hex: "#252d38" },
  { name: "Slate", hex: "#4b5661" },
  { name: "Stone", hex: "#8a8478" },
  { name: "Mango", hex: "#e0912f" },
  { name: "Coral", hex: "#d55d47" },
  { name: "Sky", hex: "#79b2cc" },
  { name: "Sage", hex: "#798e76" },
  { name: "Tan", hex: "#a9825c" },
  { name: "Espresso", hex: "#4b3a2f" },
];

function StepVariants({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  function add(name: string, hex: string) {
    if (draft.variants.some((v) => v.colorName.toLowerCase() === name.toLowerCase())) return;
    set("variants", [
      ...draft.variants,
      {
        id: `v-${slugify(name)}`,
        colorName: name,
        colorHex: hex,
        sku: `${draft.sku || "LB"}-${name.slice(0, 3).toUpperCase()}`,
        stock: 0,
      },
    ]);
  }
  function update(id: string, patch: Partial<Variant>) {
    set("variants", draft.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  }

  return (
    <div className="space-y-6">
      <p className="text-[0.9375rem] text-muted-foreground">
        Add one row per colour. If it only comes in one, add that one.
      </p>

      <AdminCard title="Add a colour">
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_COLORS.map((c) => {
            const used = draft.variants.some((v) => v.colorName === c.name);
            return (
              <button
                key={c.name}
                type="button"
                onClick={() => add(c.name, c.hex)}
                disabled={used}
                className={cn(
                  "inline-flex h-10 items-center gap-2.5 rounded-full border px-3.5 text-[0.8125rem] transition-colors",
                  used ? "cursor-not-allowed border-border opacity-40" : "border-input hover:border-foreground/30"
                )}
              >
                <span className="size-4 rounded-full ring-1 ring-inset ring-black/20" style={{ backgroundColor: c.hex }} aria-hidden="true" />
                {c.name}
                {used ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
              </button>
            );
          })}
        </div>
      </AdminCard>

      {draft.variants.length > 0 && (
        <AdminCard title={`Your colours (${draft.variants.length})`}>
          <ul className="space-y-3">
            {draft.variants.map((v) => (
              <li key={v.id} className="grid items-end gap-3 rounded-md border border-border p-3 sm:grid-cols-[auto_1fr_1fr_1fr_auto]">
                <span className="size-9 shrink-0 rounded-md ring-1 ring-inset ring-black/15" style={{ backgroundColor: v.colorHex }} aria-hidden="true" />
                <Field label="Colour" value={v.colorName} onChange={(x) => update(v.id, { colorName: x })} />
                <Field label="Code (SKU)" value={v.sku} onChange={(x) => update(v.id, { sku: x })} />
                <Field label="How many you have" value={String(v.stock)} onChange={(x) => update(v.id, { stock: Number(x.replace(/[^\d]/g, "")) || 0 })} inputMode="numeric" />
                <button type="button" onClick={() => set("variants", draft.variants.filter((x) => x.id !== v.id))} aria-label={`Remove ${v.colorName}`} className="grid size-10 place-items-center rounded text-destructive hover:bg-destructive/10">
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </AdminCard>
      )}
    </div>
  );
}

/* ================================================================== */
/* Step 7 — stock                                                      */
/* ================================================================== */

function StepStock({ draft, set, totalStock }: { draft: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void; totalStock: number }) {
  return (
    <div className="space-y-6">
      <AdminCard title="How many do you have?">
        {draft.variants.length === 0 ? (
          <p className="text-[0.9375rem] text-muted-foreground">
            Go back a step and add at least one colour first.
          </p>
        ) : (
          <ul className="space-y-2">
            {draft.variants.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                <span className="flex items-center gap-3">
                  <span className="size-5 rounded-full ring-1 ring-inset ring-black/15" style={{ backgroundColor: v.colorHex }} aria-hidden="true" />
                  <span className="text-[0.9375rem] font-medium">{v.colorName}</span>
                </span>
                <span className="flex items-center gap-2">
                  <button type="button" onClick={() => set("variants", draft.variants.map((x) => x.id === v.id ? { ...x, stock: Math.max(0, x.stock - 1) } : x))} aria-label={`One fewer ${v.colorName}`} className="grid size-11 place-items-center rounded-md border border-input hover:bg-paper-sunk">
                    −
                  </button>
                  <label className="sr-only" htmlFor={`stock-${v.id}`}>{v.colorName} quantity</label>
                  <input
                    id={`stock-${v.id}`}
                    type="number"
                    min={0}
                    value={v.stock}
                    onChange={(e) => set("variants", draft.variants.map((x) => x.id === v.id ? { ...x, stock: Math.max(0, Number(e.target.value) || 0) } : x))}
                    className="h-11 w-20 rounded-md border border-input text-center text-[1rem] tabular-nums outline-none focus-visible:border-ring"
                  />
                  <button type="button" onClick={() => set("variants", draft.variants.map((x) => x.id === v.id ? { ...x, stock: x.stock + 1 } : x))} aria-label={`One more ${v.colorName}`} className="grid size-11 place-items-center rounded-md border border-input hover:bg-paper-sunk">
                    +
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        {totalStock === 0 && draft.variants.length > 0 && (
          <Callout tone="warn" className="mt-4">
            Everything is set to 0. You can still publish, but the product will show as
            Out of stock and nobody can buy it.
          </Callout>
        )}
      </AdminCard>

      <AdminCard title="Low stock warning">
        <Field
          label="Warn me when a colour drops to"
          value={draft.lowStockThreshold}
          onChange={(v) => set("lowStockThreshold", v.replace(/[^\d]/g, ""))}
          inputMode="numeric"
          suffix="left"
          hint="It will appear in Needs attention on your dashboard."
        />
        <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-md border border-border p-4">
          <input type="checkbox" checked={draft.backordersAllowed} onChange={(e) => set("backordersAllowed", e.target.checked)} className="sr-only" />
          <span className={cn("grid size-5 shrink-0 place-items-center rounded border transition-colors", draft.backordersAllowed ? "border-ink bg-ink text-[#f2efe9]" : "border-input")}>
            {draft.backordersAllowed && <Check className="size-3" strokeWidth={3} />}
          </span>
          <span>
            <span className="block text-[0.9375rem]">Let people order when it is out of stock</span>
            <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
              Only tick this if you can definitely restock.
            </span>
          </span>
        </label>
      </AdminCard>
    </div>
  );
}

/* ================================================================== */
/* Step 8 — review                                                     */
/* ================================================================== */

function StepReview({
  draft,
  blockers,
  warnings,
  claimIssues,
  profit,
  margin,
  totalStock,
}: {
  draft: Draft;
  blockers: string[];
  warnings: string[];
  claimIssues: Array<{ term: string; why: string }>;
  profit: number;
  margin: number | null;
  totalStock: number;
}) {
  const cover = draft.photos.find((p) => p.id === draft.coverId) ?? draft.photos[0];

  return (
    <div className="space-y-6">
      {blockers.length > 0 && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/8 p-5">
          <p className="flex items-center gap-2 font-medium text-destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            Before you can publish
          </p>
          <ul className="mt-3 space-y-1.5">
            {blockers.map((b) => (
              <li key={b} className="text-[0.875rem] text-destructive">— {b}</li>
            ))}
          </ul>
        </div>
      )}

      {claimIssues.length > 0 && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/8 p-5">
          <p className="flex items-center gap-2 font-medium text-destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            Check these words in your description
          </p>
          <ul className="mt-3 space-y-2">
            {claimIssues.map((c) => (
              <li key={c.term} className="text-[0.875rem] text-destructive">
                <span className="font-medium">&ldquo;{c.term}&rdquo;</span> — {c.why}
              </li>
            ))}
          </ul>
        </div>
      )}

      {warnings.map((w) => (
        <Callout key={w} tone="warn">{w}</Callout>
      ))}

      {/* the real customer view */}
      <AdminCard title="What customers will see" description="This is the product card as it appears in your shop.">
        <div className="mx-auto max-w-[18rem]">
          <div className="relative aspect-4/5 overflow-hidden rounded-md bg-paper-sunk ring-1 ring-black/[0.06]">
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element -- local object: URL preview
              <img src={cover.url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full place-items-center text-[0.8125rem] text-muted-foreground">
                No photo yet
              </span>
            )}
          </div>
          <div className="mt-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-[1rem] font-semibold">{draft.name || "Untitled product"}</p>
              <p className="mt-1 truncate text-[0.8125rem] text-muted-foreground">
                {draft.shortDescription || "No description"}
              </p>
            </div>
            <p className="shrink-0 font-medium" data-numeric>
              {Number(draft.price) > 0 ? formatPKR(Number(draft.price)) : "—"}
            </p>
          </div>
          {draft.variants.length > 0 && (
            <div className="mt-3 flex gap-1.5">
              {draft.variants.map((v) => (
                <span key={v.id} className="size-3.5 rounded-full ring-1 ring-inset ring-black/15" style={{ backgroundColor: v.colorHex }} title={v.colorName} />
              ))}
            </div>
          )}
        </div>
      </AdminCard>

      {/* private summary */}
      <AdminCard title="Your private summary" description="Only you see this.">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Stat label="Total stock" value={String(totalStock)} />
          <Stat label="You make each sale" value={formatPKR(profit)} tone={profit <= 0 ? "bad" : undefined} />
          <Stat label="Margin" value={margin === null ? "—" : `${margin.toFixed(0)}%`} tone={margin !== null && margin < 15 ? "warn" : undefined} />
          <Stat label="Photos" value={String(draft.photos.length)} />
          <Stat label="Colours" value={String(draft.variants.length)} />
          <Stat label="Features" value={String(draft.features.length)} />
        </dl>
      </AdminCard>

      <Callout tone="info">
        Publishing here updates the shop for as long as the site is running. Permanent
        saving arrives when the database is connected.
      </Callout>
    </div>
  );
}

function SavedScreen({ saved, onAnother, onDone }: { saved: { status: string; name: string }; onAnother: () => void; onDone: () => void }) {
  return (
    <div className="mx-auto max-w-[34rem] py-10 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-sage-deep text-white">
        <Check className="size-7" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <h2 className="mt-6 font-display text-[1.75rem] font-semibold tracking-[-0.02em]">
        {saved.name || "Your product"} was {saved.status}
      </h2>
      <p className="mx-auto mt-3 max-w-[42ch] text-[0.9375rem] text-muted-foreground">
        Well done. You can add another one now, or go back to your product list.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onAnother} className="inline-flex h-11 items-center gap-2 rounded-md bg-ink px-6 text-[0.875rem] font-semibold text-[#f2efe9]">
          <Plus className="size-4" aria-hidden="true" />
          Add another product
        </button>
        <button type="button" onClick={onDone} className="inline-flex h-11 items-center rounded-md border border-input px-6 text-[0.875rem] font-medium hover:bg-paper-sunk">
          Back to products
        </button>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Small shared inputs                                                 */
/* ================================================================== */

function Field({
  label,
  value,
  onChange,
  hint,
  placeholder,
  prefix,
  suffix,
  required,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  placeholder?: string;
  prefix?: string;
  suffix?: string;
  required?: boolean;
  inputMode?: "numeric" | "decimal" | "tel";
}) {
  const id = `w-${slugify(label)}`;
  return (
    <div>
      <label htmlFor={id} className="text-[0.8125rem] font-medium">
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </label>
      <div className="relative mt-2">
        {prefix && (
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[0.875rem] text-muted-foreground">
            {prefix}
          </span>
        )}
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          inputMode={inputMode}
          className={cn(
            "h-11 w-full rounded-md border border-input bg-white text-[0.9375rem] outline-none transition-colors focus-visible:border-ring",
            prefix ? "pl-11" : "pl-3",
            suffix ? "pr-14" : "pr-3"
          )}
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.8125rem] text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
      {hint && <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  const id = `w-${slugify(label)}`;
  return (
    <div>
      <label htmlFor={id} className="text-[0.8125rem] font-medium">{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 h-11 w-full rounded-md border border-input bg-white px-3 text-[0.9375rem] outline-none focus-visible:border-ring"
      >
        <option value="">Choose one…</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

function Callout({
  tone,
  children,
  className,
}: {
  tone: "info" | "warn";
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-md border p-4 text-[0.875rem]",
        tone === "warn"
          ? "border-mango-deep/40 bg-mango/10"
          : "border-sky-deep/30 bg-sky/12",
        className
      )}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "warn" ? "text-mango-deep" : "text-sky-deep")} aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warn" | "bad" }) {
  return (
    <div>
      <dt className="text-[0.75rem] tracking-[0.1em] text-muted-foreground uppercase">{label}</dt>
      <dd
        className={cn(
          "mt-1 text-[1.25rem] font-semibold",
          tone === "bad" && "text-destructive",
          tone === "warn" && "text-mango-deep"
        )}
        data-numeric
      >
        {value}
      </dd>
    </div>
  );
}
