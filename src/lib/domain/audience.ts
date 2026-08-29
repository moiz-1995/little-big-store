/**
 * AUDIENCES — the scale the whole site runs on.
 *
 * LITTLE / BIG is not two worlds, it is a continuum: the same standard at
 * seven different stages of life. Choosing a stage re-themes the storefront —
 * accent colours, surface temperature, corner radius, motion energy and copy
 * all shift — and filters the catalogue to what that person actually carries.
 *
 * The five life stages are ordered by real bag capacity, so the scale
 * demonstrates the brand name rather than illustrating it. `mum` and `dad` sit
 * outside the ladder: they are households, not ages.
 */

/**
 * Cookie the chosen audience is stored in.
 *
 * Declared here, beside the types, because BOTH sides need it: client code
 * writes the cookie and server code reads it. Keeping it in the server-only
 * reader module would drag `next/headers` into the browser bundle.
 */
export const AUDIENCE_COOKIE = "lb_audience";

export type AudienceId =
  | "toddler"
  | "child"
  | "teen"
  | "young-adult"
  | "adult"
  | "mum"
  | "dad";

export interface AudienceTheme {
  /** Primary accent — buttons, active states, the slash. */
  accent: string;
  /** Softer accent for large fills and glows. */
  accentSoft: string;
  /** Deep tone used for text on accent-tinted surfaces. */
  accentInk: string;
  /** Page surface tint. Warm for the young end, cool for the working end. */
  surface: string;
  /** Raised surface (cards, header). */
  surfaceRaised: string;
  /** Sunk surface (hover fills, tracks). */
  surfaceSunk: string;
  /** Corner radius in px. Playful at the young end, crisp at the old end. */
  radius: number;
  /**
   * Motion energy, 0–1. Multiplies durations and spring bounce.
   * Toddler bounces; adult glides.
   */
  energy: number;
}

export interface Audience {
  id: AudienceId;
  /** Nav label. */
  label: string;
  /** The age band or role, shown under the label. */
  band: string;
  /** One line of positioning used on the audience page. */
  headline: string;
  description: string;
  /** Which of the two worlds this stage mostly lives in. */
  world: "little" | "big";
  /** Ordered on the life-stage ladder; null for household roles. */
  rung: number | null;
  /** The hero product for this stage. */
  heroSlug: string;
  theme: AudienceTheme;
  /** Category slugs surfaced first on this audience's page. */
  categorySlugs: string[];
}

export const AUDIENCES: Audience[] = [
  {
    id: "toddler",
    label: "Toddler",
    band: "2–4 yrs",
    headline: "Small enough to carry themselves.",
    description:
      "Ten litres, wide soft straps and one compartment that opens flat, so a small person can find their own spare jumper.",
    world: "little",
    rung: 0,
    heroSlug: "sprout-preschool-backpack",
    categorySlugs: ["preschool-backpacks", "lunch-bags", "kids-bottles"],
    theme: {
      accent: "#D9642F",
      accentSoft: "#F2B25C",
      accentInk: "#4A2109",
      surface: "#FBF2E4",
      surfaceRaised: "#FFF9EF",
      surfaceSunk: "#F0E2CB",
      radius: 14,
      energy: 1,
    },
  },
  {
    id: "child",
    label: "Child",
    band: "5–11 yrs",
    headline: "Small bag. Serious school day.",
    description:
      "Fourteen to eighteen litres, a padded harness and a base panel that survives being dragged across a playground.",
    world: "little",
    rung: 1,
    heroSlug: "orbit-kids-backpack",
    categorySlugs: [
      "school-backpacks",
      "insulated-lunch-boxes",
      "kids-bottles",
      "pencil-cases",
      "stationery",
    ],
    theme: {
      accent: "#C2761C",
      accentSoft: "#F0A03C",
      accentInk: "#3A2409",
      surface: "#F8F1E6",
      surfaceRaised: "#FFFBF4",
      surfaceSunk: "#EDE0CD",
      radius: 10,
      energy: 0.85,
    },
  },
  {
    id: "teen",
    label: "Teen",
    band: "12–17 yrs",
    headline: "Books, kit, laptop, all of it.",
    description:
      "Eighteen litres and up, with a padded sleeve, a bottle pocket and nothing that looks like it was chosen by a parent.",
    world: "little",
    rung: 2,
    heroSlug: "commuter-everyday-backpack",
    categorySlugs: ["school-backpacks", "everyday-backpacks", "sling-bags", "stationery"],
    theme: {
      accent: "#B8442E",
      accentSoft: "#E4674F",
      accentInk: "#3A140B",
      surface: "#F5F1EC",
      surfaceRaised: "#FDFAF6",
      surfaceSunk: "#E7DFD5",
      radius: 7,
      energy: 0.7,
    },
  },
  {
    id: "young-adult",
    label: "Student",
    band: "18–24 yrs",
    headline: "Campus, commute, weekend away.",
    description:
      "One bag that goes to a lecture, a shift and a bus to another city without looking like three different bags.",
    world: "big",
    rung: 3,
    heroSlug: "transit-travel-backpack",
    categorySlugs: [
      "everyday-backpacks",
      "laptop-backpacks",
      "sling-bags",
      "travel-backpacks",
      "wallets",
    ],
    theme: {
      accent: "#5F7A5D",
      accentSoft: "#9DB39A",
      accentInk: "#1C2A1B",
      surface: "#F2F3EF",
      surfaceRaised: "#FBFCF9",
      surfaceSunk: "#E2E5DC",
      radius: 6,
      energy: 0.6,
    },
  },
  {
    id: "adult",
    label: "Work",
    band: "Office & travel",
    headline: "Work bag. Without the work-bag energy.",
    description:
      "A suspended laptop sleeve, a water-resistant shell and a profile that does not announce itself in a meeting.",
    world: "big",
    rung: 4,
    heroSlug: "meridian-laptop-backpack",
    categorySlugs: [
      "laptop-backpacks",
      "laptop-bags",
      "office-bags",
      "duffle-bags",
      "bottles",
    ],
    theme: {
      accent: "#4D8BA7",
      accentSoft: "#A9D2E4",
      accentInk: "#0F2934",
      surface: "#F1F3F4",
      surfaceRaised: "#FBFCFC",
      surfaceSunk: "#E0E5E8",
      radius: 5,
      energy: 0.5,
    },
  },
  {
    id: "mum",
    label: "For Mums",
    band: "Household",
    headline: "One bag, and everyone else's things in it.",
    description:
      "Handbags, totes and shoulder bags with a structured base, a findable pocket and room for somebody else's water bottle.",
    world: "big",
    rung: null,
    heroSlug: "carry-all-handbag",
    categorySlugs: ["handbags", "totes", "crossbody-bags", "bottles", "insulated-lunch-boxes"],
    theme: {
      accent: "#A8563C",
      accentSoft: "#D8A184",
      accentInk: "#3B1B10",
      surface: "#F8F2EC",
      surfaceRaised: "#FFFBF7",
      surfaceSunk: "#EDE0D5",
      radius: 8,
      energy: 0.65,
    },
  },
  {
    id: "dad",
    label: "For Dads",
    band: "Household",
    headline: "Wallet, bag, bottle. Nothing extra.",
    description:
      "Bifold wallets, card holders and office bags in leather-look finishes, built plain and meant to last.",
    world: "big",
    rung: null,
    heroSlug: "fold-bifold-wallet",
    categorySlugs: ["wallets", "office-bags", "laptop-bags", "bottles", "duffle-bags"],
    theme: {
      accent: "#3E4C59",
      accentSoft: "#8B98A3",
      accentInk: "#131A21",
      surface: "#F2F2F1",
      surfaceRaised: "#FBFBFA",
      surfaceSunk: "#E2E3E2",
      radius: 4,
      energy: 0.45,
    },
  },
];

export const AUDIENCE_BY_ID = new Map(AUDIENCES.map((a) => [a.id, a]));

/** The ordered life-stage ladder, for the hero scale. */
export const LADDER = AUDIENCES.filter((a) => a.rung !== null).sort(
  (a, b) => (a.rung ?? 0) - (b.rung ?? 0)
);

/** The household roles, shown as a separate pair. */
export const HOUSEHOLD = AUDIENCES.filter((a) => a.rung === null);

export const isAudienceId = (v: string): v is AudienceId =>
  AUDIENCE_BY_ID.has(v as AudienceId);

/**
 * Emits the CSS custom properties for an audience.
 * Applied to `<html data-audience="...">` so a single attribute repaints the
 * entire storefront — see `globals.css`.
 */
export function audienceCssVars(a: Audience): Record<string, string> {
  return {
    "--world": a.theme.accent,
    "--world-soft": a.theme.accentSoft,
    "--world-ink": a.theme.accentInk,
    "--background": a.theme.surfaceRaised,
    "--paper": a.theme.surface,
    "--paper-raised": a.theme.surfaceRaised,
    "--paper-sunk": a.theme.surfaceSunk,
    "--radius": `${a.theme.radius}px`,
    "--energy": String(a.theme.energy),
  };
}
