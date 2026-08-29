/**
 * Which products are modelled in 3D, and how.
 *
 * One source of truth, imported by BOTH the offline renderer
 * (`scripts/3d/render.mjs`) and the live viewer on the product page. If they
 * disagreed, the object you spin would not be the object in the photograph.
 *
 * Plain JavaScript rather than TypeScript so the Node renderer can import it
 * directly without a build step; the app gets types from the JSDoc below.
 *
 * Products absent from this map simply have no 3D view — the gallery falls
 * back to stills, which is a complete experience on its own.
 */

/**
 * @typedef {"backpack"|"wallet"|"handbag"|"bottle"|"lunchbox"|"briefcase"|"flatcase"|"duffle"|"tumbler"|"pouch"|"sleeve"|"bundleSet"} Build3D
 * @typedef {{ name: string, body: string, accent?: string, lining?: string }} Colorway3D
 * @typedef {{ slug: string, build: Build3D, temp: "warm"|"cool", small?: boolean, colorways: Colorway3D[] }} Product3DEntry
 */

/** Studio sweeps. Warm for the young end of the scale, cool for the working end. */
export const BACKDROPS_3D = {
  warm: ["#E7D0AC", "#C1774E", "#E0A04E", "#CE7C69"],
  cool: ["#8B98A2", "#6C8394", "#8FA38C", "#414E5C"],
};

const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

/**
 * Picks the sweep a product reads against: maximum luminance contrast, with a
 * deterministic wobble so a grid of products is not monotone.
 */
export function pickBackdrop3D(bodyHex, temp, seed) {
  const set = BACKDROPS_3D[temp] ?? BACKDROPS_3D.cool;
  const bl = luminance(bodyHex);
  const ranked = [...set]
    .map((b) => ({ b, c: Math.abs(luminance(b) - bl) }))
    .sort((x, y) => y.c - x.c);
  return ranked[seed % 2].b;
}

/** @type {Product3DEntry[]} */
export const CATALOG_3D = [
  { slug: "sprout-preschool-backpack", build: "backpack", temp: "warm", archetype: "preschool",
    colorways: [
      { name: "Sage", body: "#8ba687", accent: "#7a9576", lining: "#2f3a2e" },
      { name: "Coral", body: "#dc6d56", accent: "#c75d48", lining: "#3a1d16" },
    ] },
  { slug: "orbit-kids-backpack", build: "backpack", temp: "warm", archetype: "teen",
    colorways: [
      { name: "Mango", body: "#e0912f", accent: "#c87f26", lining: "#2b3440" },
      { name: "Sky", body: "#79b2cc", accent: "#6a9db5", lining: "#243642" },
      { name: "Coral", body: "#d55d47", accent: "#bd5040", lining: "#3a1d16" },
    ] },
  { slug: "playground-backpack", build: "backpack", temp: "warm", archetype: "primary",
    colorways: [
      { name: "Ink", body: "#333c48", accent: "#2a323c", lining: "#414b57" },
      { name: "Sky", body: "#79b2cc", accent: "#6a9db5", lining: "#243642" },
    ] },
  { slug: "commuter-everyday-backpack", build: "backpack", temp: "cool", archetype: "commuter",
    colorways: [
      { name: "Slate", body: "#4b5661", accent: "#414b55", lining: "#2f3a44" },
      { name: "Sage", body: "#798e76", accent: "#6b7f69", lining: "#38413a" },
    ] },
  { slug: "meridian-laptop-backpack", build: "backpack", temp: "cool", archetype: "laptop",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#1e2530", lining: "#3c4854" },
      { name: "Stone", body: "#8a8478", accent: "#7a7469", lining: "#4a473f" },
      { name: "Slate", body: "#4b5661", accent: "#414b55", lining: "#39434f" },
    ] },
  { slug: "transit-travel-backpack", build: "backpack", temp: "cool", archetype: "travel",
    colorways: [
      { name: "Ink", body: "#212831", accent: "#1a2029", lining: "#3c4854" },
      { name: "Sage", body: "#728770", accent: "#657a63", lining: "#38413a" },
    ] },

  { slug: "fold-bifold-wallet", build: "wallet", temp: "cool",
    colorways: [
      { name: "Espresso", body: "#4b3a2f", accent: "#c9a227" },
      { name: "Ink", body: "#252d38", accent: "#4d8ba7" },
      { name: "Tan", body: "#a9825c", accent: "#3a2c22" },
    ] },
  { slug: "pocket-card-holder", build: "wallet", temp: "cool", small: true,
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#98a1ac" },
      { name: "Tan", body: "#a9825c", accent: "#3a2c22" },
    ] },

  { slug: "carry-all-handbag", build: "handbag", temp: "warm", form: "tote",
    colorways: [
      { name: "Tan", body: "#a9825c", accent: "#95724f" },
      { name: "Ink", body: "#252d38", accent: "#1e2530" },
      { name: "Sage", body: "#798e76", accent: "#6b7f69" },
    ] },
  { slug: "daybreak-shoulder-bag", build: "handbag", temp: "warm", form: "shoulder",
    colorways: [
      { name: "Stone", body: "#8a8478", accent: "#7a7469" },
      { name: "Espresso", body: "#4b3a2f", accent: "#3e3027" },
    ] },

  { slug: "pip-kids-bottle", build: "bottle", temp: "warm",
    colorways: [
      { name: "Coral", body: "#dc6d56", accent: "#f2ece2" },
      { name: "Sky", body: "#84bcd4", accent: "#22303a" },
      { name: "Mango", body: "#e5a039", accent: "#2b3440" },
    ] },
  { slug: "level-insulated-bottle", build: "bottle", temp: "cool",
    colorways: [
      { name: "Slate", body: "#5a666f", accent: "#22303a" },
      { name: "Sage", body: "#798e76", accent: "#f0eadf" },
    ] },

  { slug: "recess-lunch-bag", build: "lunchbox", temp: "warm", small: true,
    colorways: [
      { name: "Sky", body: "#84bcd4", accent: "#22303a" },
      { name: "Mango", body: "#e5a039", accent: "#2b3440" },
    ] },
  { slug: "bento-lunch-box", build: "lunchbox", temp: "warm",
    colorways: [
      { name: "Mango", body: "#e0912f", accent: "#2b3440" },
      { name: "Sky", body: "#79b2cc", accent: "#f0eadf" },
      { name: "Sage", body: "#87a284", accent: "#2b3440" },
    ] },
  { slug: "peg-kit-drawstring-bag", build: "drawstring", temp: "warm",
    colorways: [
      { name: "Ink", body: "#2c343e", accent: "#e0912f" },
      { name: "Coral", body: "#d96a52", accent: "#f0eadf" },
      { name: "Sky", body: "#79b2cc", accent: "#2b3440" },
    ] },

  { slug: "keep-insulated-lunch-box", build: "lunchbox", temp: "warm",
    colorways: [
      { name: "Slate", body: "#4a545f", accent: "#e0912f" },
      { name: "Sage", body: "#87a284", accent: "#f0eadf" },
    ] },

  { slug: "folio-laptop-bag", build: "briefcase", temp: "cool",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7" },
      { name: "Stone", body: "#8a8478", accent: "#2b3440" },
    ] },
  { slug: "brief-office-bag", build: "briefcase", temp: "cool",
    colorways: [
      { name: "Espresso", body: "#4b3a2f", accent: "#c9a227" },
      { name: "Ink", body: "#252d38", accent: "#98a1ac" },
    ] },

  { slug: "market-tote", build: "handbag", temp: "warm", form: "market",
    colorways: [
      { name: "Stone", body: "#8a8478", accent: "#2f3a46" },
      { name: "Ink", body: "#2c343e", accent: "#9fc9db" },
    ] },
  { slug: "shift-sling", build: "handbag", temp: "cool", form: "sling",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7" },
      { name: "Slate", body: "#4b5661", accent: "#22303a" },
    ] },

  { slug: "line-up-pencil-case", build: "flatcase", temp: "warm", small: true,
    colorways: [
      { name: "Ink", body: "#2c343e", accent: "#e0912f" },
      { name: "Coral", body: "#d96a52", accent: "#f2ece2" },
    ] },
  { slug: "haul-duffle-40", build: "duffle", temp: "cool",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7" },
      { name: "Stone", body: "#8a8478", accent: "#2b3440" },
    ] },

  { slug: "set-square-geometry-box", build: "flatcase", temp: "warm",
    colorways: [
      { name: "Ink", body: "#2c343e", accent: "#e0912f" },
      { name: "Sky", body: "#79b2cc", accent: "#22303a" },
      { name: "Coral", body: "#d96a52", accent: "#f2ece2" },
    ] },
  { slug: "first-marks-pencil-pouch", build: "pouch", temp: "warm", small: true,
    colorways: [
      { name: "Coral", body: "#d96a52", accent: "#f2ece2" },
      { name: "Sky", body: "#79b2cc", accent: "#22303a" },
    ] },
  { slug: "bright-spark-art-folder", build: "flatcase", temp: "warm",
    colorways: [
      { name: "Sky", body: "#79b2cc", accent: "#22303a" },
      { name: "Mango", body: "#e0912f", accent: "#2b3440" },
    ] },
  { slug: "campus-college-backpack", build: "backpack", temp: "cool", archetype: "campus",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#1e2530", lining: "#3c4854" },
      { name: "Sage", body: "#798e76", accent: "#6b7f69", lining: "#38413a" },
      { name: "Stone", body: "#8a8478", accent: "#7a7469", lining: "#4a473f" },
    ] },
  { slug: "court-gym-duffle", build: "duffle", temp: "cool", small: true,
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7" },
      { name: "Coral", body: "#d55d47", accent: "#2b3440" },
    ] },
  { slug: "slate-laptop-sleeve", build: "sleeve", temp: "cool",
    colorways: [
      { name: "Slate", body: "#4b5661", accent: "#22303a" },
      { name: "Stone", body: "#8a8478", accent: "#2b3440" },
    ] },
  { slug: "switch-tech-pouch", build: "pouch", temp: "cool",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7" },
      { name: "Sage", body: "#798e76", accent: "#f0eadf" },
    ] },
  { slug: "steady-travel-tumbler", build: "tumbler", temp: "cool",
    colorways: [
      { name: "Slate", body: "#5a666f", accent: "#22303a" },
      { name: "Espresso", body: "#4b3a2f", accent: "#c9a227" },
      { name: "Sage", body: "#798e76", accent: "#22303a" },
    ] },
  { slug: "pip-toddler-tumbler", build: "tumbler", temp: "warm", small: true, handles: true,
    colorways: [
      { name: "Coral", body: "#dc6d56", accent: "#2b3440" },
      { name: "Sky", body: "#84bcd4", accent: "#2b3440" },
    ] },
  { slug: "round-coin-pouch", build: "pouch", temp: "cool", small: true,
    colorways: [
      { name: "Tan", body: "#a9825c", accent: "#3a2c22" },
      { name: "Ink", body: "#252d38", accent: "#98a1ac" },
    ] },
  { slug: "passage-passport-holder", build: "wallet", temp: "cool", small: true,
    colorways: [
      { name: "Espresso", body: "#4b3a2f", accent: "#c9a227" },
      { name: "Ink", body: "#252d38", accent: "#4d8ba7" },
    ] },
  { slug: "everyday-changing-bag", build: "handbag", temp: "warm", form: "changing",
    colorways: [
      { name: "Stone", body: "#8a8478", accent: "#7a7469" },
      { name: "Ink", body: "#252d38", accent: "#1e2530" },
    ] },
  { slug: "loop-crossbody", build: "handbag", temp: "warm", form: "crossbody",
    colorways: [
      { name: "Tan", body: "#a9825c", accent: "#95724f" },
      { name: "Ink", body: "#252d38", accent: "#1e2530" },
    ] },
  { slug: "first-bell-school-set", build: "bundleSet", temp: "warm", small: true,
    colorways: [
      { name: "Mango", body: "#e0912f", accent: "#7fb6cf", lining: "#2b3440" },
      { name: "Sky", body: "#79b2cc", accent: "#e0912f", lining: "#243642" },
    ] },
  { slug: "desk-to-door-set", build: "bundleSet", temp: "cool",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
    ] },
];

const BY_SLUG = new Map(CATALOG_3D.map((e) => [e.slug, e]));

/**
 * The 3D spec for one product in one colourway, or null if it is not modelled.
 * @returns {{ build: Build3D, colorway: Colorway3D, backdrop: string, small: boolean, handles: boolean } | null}
 */
export function spec3DFor(slug, colorName) {
  const entry = BY_SLUG.get(slug);
  if (!entry) return null;

  const idx = Math.max(
    0,
    entry.colorways.findIndex((c) => c.name === colorName)
  );
  const cw = entry.colorways[idx];
  if (!cw) return null;

  return {
    build: entry.build,
    colorway: cw,
    backdrop: pickBackdrop3D(cw.body, entry.temp, entry.slug.length + idx),
    small: !!entry.small,
    handles: !!entry.handles,
    // Which silhouette to build. Backpacks are seven different objects, not
    // one object at seven sizes, so this is not optional for that family.
    archetype: entry.archetype,
    form: entry.form,
  };
}

export const has3D = (slug) => BY_SLUG.has(slug);

/**
 * Tallest member of each product family, in scene units.
 *
 * `frame()` used to derive camera distance from the subject's own bounding
 * box, so every product filled the same fraction of the frame no matter how
 * big it was. Framing against a family reference instead is what makes a
 * 10-litre preschool pack render visibly smaller than a 38-litre travel pack.
 *
 * Both the offline renderer and the live viewer read this, so a still and the
 * object you spin can never disagree about size.
 */
export const FAMILY_REF = {
  backpack: 3.42,
  bundleSet: 3.42,
  handbag: 2.7,
  duffle: 2.1,
  briefcase: 2.05,
  drawstring: 2.05,
  bottle: 2.2,
  tumbler: 1.6,
  lunchbox: 1.55,
  sleeve: 1.3,
  flatcase: 1.2,
  pouch: 1.05,
  wallet: 0.9,
};

/**
 * Lens per product.
 *
 * Perspective signature is the strongest "this is a different photograph" cue
 * available and it costs one number: a wide lens close in makes a small bag
 * feel small and near; a long lens flattens a big pack and makes it feel
 * monumental. `fov` always applies. `swing` is a BIAS, not an override — it is
 * added only to roles that are already off-axis, because the front and scale
 * roles have to stay square to the product or the catalogue stops being
 * comparable across a grid.
 */
export const CAMERA_BY_SLUG = {
  "sprout-preschool-backpack": { fov: 42, swing: -0.1, lift: -0.04 },
  "playground-backpack": { fov: 36, swing: -0.04, lift: 0 },
  "orbit-kids-backpack": { fov: 32, swing: 0, lift: 0.02 },
  "commuter-everyday-backpack": { fov: 27, swing: 0.04, lift: 0.03 },
  "meridian-laptop-backpack": { fov: 25, swing: 0.07, lift: 0.02 },
  "campus-college-backpack": { fov: 25, swing: 0.02, lift: 0.05 },
  "transit-travel-backpack": { fov: 22, swing: 0.09, lift: -0.02 },
};

/** Merge role framing with a product's lens. Frontal roles stay frontal. */
export function cameraFor(role, slug) {
  const per = CAMERA_BY_SLUG[slug];
  if (!per) return role;
  const offAxis = Math.abs(role.angle ?? 0) > 0.01;
  return {
    ...role,
    fov: per.fov,
    angle: (role.angle ?? 0) + (offAxis ? per.swing ?? 0 : 0),
    tilt: (role.tilt ?? 0) + (per.lift ?? 0),
  };
}
