import type { ProductFeature, ProductKind, ProductSpecs } from "@/lib/domain/types";

/**
 * Product description assistance.
 *
 * ============================ THE RULE ============================
 * This generator may only restate facts the owner has already entered.
 * It never introduces a claim. Words like waterproof, leakproof, BPA-free,
 * food-grade, insulated, antibacterial, shockproof, certified or guaranteed
 * are produced ONLY when the corresponding field has been filled in — and
 * even then in the softest accurate form ("water-resistant", not
 * "waterproof"; "insulated" only when insulationHours > 0).
 *
 * There is no network call here. Nothing is invented, so nothing has to be
 * fact-checked afterwards.
 * ==================================================================
 *
 * PHASE 2: `DescriptionGenerator` gains an `AiDescriptionGenerator`
 * implementation backed by the Anthropic Messages API. The same guard applies:
 * the model is given ONLY the entered attributes and is instructed to restate,
 * never to add. The template version below stays as the offline fallback.
 */

export interface DescriptionInput {
  name: string;
  kind: ProductKind;
  categoryName?: string;
  audience?: "little" | "big";
  specs: ProductSpecs;
  features: ProductFeature[];
  includedItems?: string[];
}

export interface DescriptionResult {
  shortDescription: string;
  description: string[];
  /** Attributes that were empty, so the owner can see what would improve it. */
  missing: string[];
}

export interface DescriptionGenerator {
  generate(input: DescriptionInput): DescriptionResult;
  readonly usesNetwork: boolean;
}

/**
 * Claims that are NEVER produced from an empty field. Kept as an explicit
 * list so the rule is auditable rather than implied.
 */
export const NEVER_CLAIM_WITHOUT_DATA = [
  "waterproof",
  "leakproof",
  "BPA-free",
  "food-grade",
  "insulated",
  "antibacterial",
  "shockproof",
  "warranty",
  "certified",
  "orthopaedic",
  "medically approved",
] as const;

const KIND_NOUN: Record<ProductKind, string> = {
  "kids-backpack": "school backpack",
  "adult-backpack": "backpack",
  "laptop-bag": "laptop bag",
  "travel-bag": "travel bag",
  "lunch-box": "lunch box",
  bottle: "bottle",
  wallet: "wallet",
  stationery: "stationery piece",
  handbag: "handbag",
  accessory: "everyday piece",
  bundle: "set",
};

const list = (items: string[]): string => {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
};

class TemplateDescriptionGenerator implements DescriptionGenerator {
  readonly usesNetwork = false;

  generate(input: DescriptionInput): DescriptionResult {
    const { name, kind, specs, features, includedItems } = input;
    const noun = KIND_NOUN[kind] ?? "piece";
    const missing: string[] = [];

    /* ---------- size clause: only from entered numbers ---------- */
    const sizeBits: string[] = [];
    if (specs.capacityLitres) sizeBits.push(`${specs.capacityLitres} litres`);
    if (specs.volumeMl) sizeBits.push(`${specs.volumeMl} ml`);
    if (!specs.capacityLitres && !specs.volumeMl) missing.push("Capacity or volume");

    if (specs.dimensionsCm) {
      const { w, h, d } = specs.dimensionsCm;
      sizeBits.push(`${w} × ${h} × ${d} cm`);
    } else {
      missing.push("Dimensions");
    }
    if (!specs.weightGrams) missing.push("Weight");
    if (!specs.material) missing.push("Material");

    /* ---------- short description ---------- */
    const shortParts: string[] = [];
    if (specs.capacityLitres) shortParts.push(`${specs.capacityLitres}-litre`);
    else if (specs.volumeMl) shortParts.push(`${specs.volumeMl} ml`);
    shortParts.push(noun);
    if (specs.laptopCompartment && specs.laptopSizeInches) {
      shortParts.push(`with a padded ${specs.laptopSizeInches}-inch laptop sleeve`);
    } else if (specs.compartments && specs.compartments > 1) {
      shortParts.push(`with ${specs.compartments} compartments`);
    }
    const shortDescription =
      shortParts.join(" ").replace(/^./, (m) => m.toUpperCase()) + ".";

    /* ---------- body paragraphs ---------- */
    const paragraphs: string[] = [];

    // 1. What it is and how big it is.
    const p1: string[] = [`${name} is a ${noun}`];
    if (sizeBits.length) p1.push(`measuring ${list(sizeBits)}`);
    if (specs.material) p1.push(`made from ${specs.material.toLowerCase()}`);
    paragraphs.push(`${p1.join(", ")}.`);

    // 2. How it is built — only entered construction facts.
    const build: string[] = [];
    if (specs.compartments) build.push(`${specs.compartments} compartments`);
    if (specs.laptopCompartment) {
      build.push(
        specs.laptopSizeInches
          ? `a padded sleeve for a laptop up to ${specs.laptopSizeInches} inches`
          : "a padded laptop sleeve"
      );
    }
    if (specs.bottlePocket) build.push("a side bottle pocket");
    if (specs.closure) build.push(`a ${specs.closure.toLowerCase()} closure`);
    if (specs.straps) build.push(specs.straps.toLowerCase());
    if (build.length) paragraphs.push(`It has ${list(build)}.`);

    // 3. Guarded claims — each one gated on its own field.
    const guarded: string[] = [];
    if (specs.insulationHours && specs.insulationHours > 0) {
      guarded.push(`Insulated to hold temperature for up to ${specs.insulationHours} hours`);
    }
    if (specs.waterResistant) {
      // "water-resistant", never "waterproof".
      guarded.push("Water-resistant, so light rain will not soak through");
    }
    if (specs.weightGrams) {
      guarded.push(
        specs.weightGrams >= 1000
          ? `It weighs ${(specs.weightGrams / 1000).toFixed(2)} kg empty`
          : `It weighs ${specs.weightGrams} g empty`
      );
    }
    if (specs.ageRecommendation) {
      guarded.push(`Suggested for ages ${specs.ageRecommendation}`);
    }
    if (guarded.length) paragraphs.push(`${guarded.join(". ")}.`);

    // 4. Features, restated from what the owner typed.
    if (features.length) {
      const titles = features.slice(0, 4).map((f) => f.title.toLowerCase());
      paragraphs.push(`Key details: ${list(titles)}.`);
    } else {
      missing.push("At least one feature");
    }

    // 5. What's in the box.
    if (includedItems?.length) {
      paragraphs.push(`In the box: ${list(includedItems)}.`);
    }

    return { shortDescription, description: paragraphs, missing };
  }
}

export const descriptionGenerator: DescriptionGenerator = new TemplateDescriptionGenerator();

/**
 * Checked before publishing. Flags any claim in owner-written copy that the
 * spec fields do not support, so nobody accidentally promises "waterproof"
 * on a bag whose water-resistance box is unticked.
 */
export function auditClaims(
  text: string,
  specs: ProductSpecs
): Array<{ term: string; why: string }> {
  const lower = text.toLowerCase();
  const issues: Array<{ term: string; why: string }> = [];

  const check = (term: string, supported: boolean, why: string) => {
    if (lower.includes(term) && !supported) issues.push({ term, why });
  };

  check("waterproof", false, "Nothing here is described as fully waterproof. Use “water-resistant” instead.");
  check("leakproof", false, "We have not tested for leaks. Describe the seal instead.");
  check("insulated", !!specs.insulationHours, "Add the number of hours of insulation first.");
  check("bpa-free", false, "Only say this if the supplier has confirmed it in writing.");
  check("food-grade", false, "Only say this if the supplier has confirmed it in writing.");
  check("antibacterial", false, "This is a health claim. Do not use it without a test report.");
  check("shockproof", false, "Describe the padding instead.");
  check("certified", false, "Name the certificate, or remove the word.");
  check("warranty", false, "Set up your returns policy first, then describe it in Delivery & Returns.");

  return issues;
}
