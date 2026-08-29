/**
 * LITTLE / BIG — studio media generator
 * ---------------------------------------------------------------------------
 * Phase 1 has no product photography, so we render it. Each product is built
 * from panels with their own gradients, ambient occlusion at the seams, a rim
 * light on the shadow side and a material-specific finish (matte weave for
 * fabric, hard specular for steel, soft gloss for moulded plastic), then
 * rasterised to WebP with sharp.
 *
 * Rules that keep this out of clip-art territory:
 *   - products fill ~78–84% of the frame height (ecommerce framing)
 *   - real-world proportions, taken from the spec table in src/data/products.ts
 *   - no symmetric dark shape on top of a bag (it reads as a face)
 *   - every panel edge gets a dark hairline AND a light hairline (a bevel)
 *
 * No text is drawn — librsvg font availability is not portable, and
 * measurement labels belong in accessible HTML anyway.
 *
 * Output:
 *   public/products/<slug>/<colorway>-<role>.webp
 *   public/scenes/<name>.webp
 *   src/data/generated/media-manifest.json
 *
 * Run: node scripts/generate-product-media.mjs
 *
 * SUPERSEDED for most products by scripts/3d/render.mjs, which renders real 3D
 * geometry. This script now only produces the bundle shots and the editorial
 * scenes, and merges into the manifest rather than replacing it.
 *
 * PHASE 2: delete this script. Real photography lands in Cloudinary / Supabase
 * Storage and the manifest is replaced by a `product_images` table query.
 */

import sharp from "sharp";
import { mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");

const W = 1000;
const H = 1250;

/* ========================================================================= */
/* colour                                                                    */
/* ========================================================================= */

const hex2rgb = (h) => {
  const s = h.replace("#", "");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
};
const rgb2hex = (r, g, b) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const shade = (c, t) => {
  const [r, g, b] = hex2rgb(c);
  const target = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  return rgb2hex(r + (target - r) * k, g + (target - g) * k, b + (target - b) * k);
};
const mix = (a, b, t) => {
  const [r1, g1, b1] = hex2rgb(a);
  const [r2, g2, b2] = hex2rgb(b);
  return rgb2hex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
};
/** Shadows are never pure black — they take a bounce from the backdrop. */
const shadowOf = (c) => mix(shade(c, -0.55), "#101a24", 0.35);

/* ========================================================================= */
/* defs                                                                      */
/* ========================================================================= */

/** Relative luminance, for choosing a backdrop that the product reads against. */
const luminance = (hex) => {
  const [r, g, b] = hex2rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

/**
 * Studio sweeps. A real product shot is taken on a coloured cyclorama, not on
 * white paper — the backdrop is what makes it look photographed rather than
 * cut out. LITTLE runs warm, BIG runs cool.
 */
const BACKDROPS = {
  little: [
    { key: "sand",  wall: "#E7D0AC", floor: "#CFAE80", pool: "#F8ECD6" },
    { key: "clay",  wall: "#C1774E", floor: "#9E5B38", pool: "#DC9E76" },
    { key: "mango", wall: "#E0A04E", floor: "#BE7B2C", pool: "#F4C68A" },
    { key: "coral", wall: "#CE7C69", floor: "#AC5C48", pool: "#E9A48F" },
  ],
  big: [
    { key: "slate", wall: "#8B98A2", floor: "#697782", pool: "#B9C4CC" },
    { key: "steel", wall: "#6C8394", floor: "#4B6170", pool: "#9DB2C0" },
    { key: "sage",  wall: "#8FA38C", floor: "#6D8069", pool: "#BACAB6" },
    { key: "deep",  wall: "#414E5C", floor: "#2B3642", pool: "#6C7C8C" },
  ],
};

/**
 * Pick the sweep the product will read against: maximum luminance contrast,
 * with a deterministic wobble so a grid of products is not monotone.
 */
function pickBackdrop(bodyHex, world, seed) {
  const set = BACKDROPS[world] ?? BACKDROPS.big;
  const bl = luminance(bodyHex);
  const ranked = [...set]
    .map((b) => ({ b, contrast: Math.abs(luminance(b.wall) - bl) }))
    .sort((x, y) => y.contrast - x.contrast);
  return ranked[seed % 2].b;
}

function defs(c) {
  const b = c.body;
  const isSteel = c.material === "steel";
  const isGloss = c.material === "gloss";
  const isLeather = c.material === "leather";

  return `
<defs>
  <linearGradient id="wall" x1="0.15" y1="0" x2="0.75" y2="1">
    <stop offset="0%"   stop-color="${shade(c.wall, 0.14)}"/>
    <stop offset="52%"  stop-color="${c.wall}"/>
    <stop offset="100%" stop-color="${shade(c.wall, -0.13)}"/>
  </linearGradient>
  <linearGradient id="floor" x1="0.2" y1="0" x2="0.8" y2="1">
    <stop offset="0%"   stop-color="${shade(c.floor, 0.08)}"/>
    <stop offset="60%"  stop-color="${c.floor}"/>
    <stop offset="100%" stop-color="${shade(c.floor, -0.22)}"/>
  </linearGradient>
  <!-- the pool of light the product stands in -->
  <radialGradient id="pool" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0%"   stop-color="${c.pool}" stop-opacity="0.85"/>
    <stop offset="55%"  stop-color="${c.pool}" stop-opacity="0.32"/>
    <stop offset="100%" stop-color="${c.pool}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="keylight" cx="0.32" cy="0.1" r="0.92">
    <stop offset="0%" stop-color="#ffffff" stop-opacity="0.30"/>
    <stop offset="48%" stop-color="#ffffff" stop-opacity="0.07"/>
    <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.42" r="0.82">
    <stop offset="52%" stop-color="#000000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000000" stop-opacity="0.30"/>
  </radialGradient>

  <!-- MAIN BODY. Key from upper-left, cool bounce filling the shadow side. -->
  <linearGradient id="bodyFill" x1="0.05" y1="0.02" x2="0.98" y2="0.95">
    <stop offset="0%"   stop-color="${shade(b, isSteel ? 0.42 : 0.24)}"/>
    <stop offset="18%"  stop-color="${shade(b, isSteel ? 0.16 : 0.07)}"/>
    <stop offset="46%"  stop-color="${b}"/>
    <stop offset="76%"  stop-color="${shade(b, -0.2)}"/>
    <stop offset="100%" stop-color="${shadowOf(b)}"/>
  </linearGradient>

  <!-- Secondary panels sit slightly proud: lighter top, darker bottom. -->
  <linearGradient id="panelFill" x1="0.12" y1="0" x2="0.9" y2="1">
    <stop offset="0%"   stop-color="${shade(b, 0.16)}"/>
    <stop offset="50%"  stop-color="${shade(b, -0.03)}"/>
    <stop offset="100%" stop-color="${shade(b, -0.3)}"/>
  </linearGradient>

  <!-- Side gusset: always the darkest large area, sells the third dimension. -->
  <linearGradient id="gussetFill" x1="0" y1="0" x2="1" y2="0.2">
    <stop offset="0%"   stop-color="${shade(b, -0.18)}"/>
    <stop offset="100%" stop-color="${shadowOf(b)}"/>
  </linearGradient>

  <linearGradient id="accentFill" x1="0.05" y1="0" x2="0.9" y2="1">
    <stop offset="0%"   stop-color="${shade(c.accent, 0.2)}"/>
    <stop offset="52%"  stop-color="${c.accent}"/>
    <stop offset="100%" stop-color="${shade(c.accent, -0.26)}"/>
  </linearGradient>

  <linearGradient id="hardware" x1="0" y1="0" x2="0.5" y2="1">
    <stop offset="0%"   stop-color="${shade(c.hardware, 0.5)}"/>
    <stop offset="38%"  stop-color="${c.hardware}"/>
    <stop offset="62%"  stop-color="${shade(c.hardware, 0.28)}"/>
    <stop offset="100%" stop-color="${shade(c.hardware, -0.42)}"/>
  </linearGradient>

  <linearGradient id="webbing" x1="0" y1="0" x2="1" y2="0.6">
    <stop offset="0%"   stop-color="${shade(b, -0.2)}"/>
    <stop offset="45%"  stop-color="${shade(b, -0.34)}"/>
    <stop offset="100%" stop-color="${shade(b, -0.52)}"/>
  </linearGradient>

  <linearGradient id="innerDark" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%"   stop-color="${shade(b, -0.78)}"/>
    <stop offset="60%"  stop-color="${shade(b, -0.6)}"/>
    <stop offset="100%" stop-color="${shade(b, -0.45)}"/>
  </linearGradient>
  <linearGradient id="lining" x1="0.1" y1="0" x2="0.85" y2="1">
    <stop offset="0%"   stop-color="${shade(c.lining, 0.2)}"/>
    <stop offset="55%"  stop-color="${c.lining}"/>
    <stop offset="100%" stop-color="${shade(c.lining, -0.28)}"/>
  </linearGradient>

  <!-- Broad soft highlight across the lit shoulder. -->
  <linearGradient id="spec" x1="0.05" y1="0" x2="0.85" y2="0.7">
    <stop offset="0%"   stop-color="#ffffff" stop-opacity="${isSteel ? 0.5 : isGloss ? 0.4 : isLeather ? 0.32 : 0.26}"/>
    <stop offset="34%"  stop-color="#ffffff" stop-opacity="${isSteel ? 0.12 : 0.06}"/>
    <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>

  <!-- Rim light: a bright sliver on the shadow edge. Cheapest realism there is. -->
  <linearGradient id="rim" x1="1" y1="0.3" x2="0.82" y2="0.3">
    <stop offset="0%"   stop-color="#ffffff" stop-opacity="${isSteel ? 0.55 : 0.34}"/>
    <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>

  <!-- Ambient occlusion pooling at the base of the object. -->
  <linearGradient id="ao" x1="0" y1="0.6" x2="0" y2="1">
    <stop offset="0%"   stop-color="#000000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000000" stop-opacity="0.34"/>
  </linearGradient>

  <filter id="weave" x="-4%" y="-4%" width="108%" height="108%">
    <feTurbulence type="fractalNoise" baseFrequency="1.15 0.78" numOctaves="4" seed="${c.seed}" result="t"/>
    <feColorMatrix in="t" type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope="${isSteel ? 0.05 : isLeather ? 0.09 : 0.16}"/></feComponentTransfer>
  </filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed="${c.seed + 11}"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope="0.05"/></feComponentTransfer>
  </filter>
  <filter id="softShadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter>
  <filter id="midShadow"  x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="12"/></filter>
  <filter id="tight"      x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>
</defs>`;
}

/** Horizon: where the cyclorama wall curves into the floor. */
const HZ = 742;
const backdrop = () => `
<rect width="${W}" height="${H}" fill="url(#wall)"/>
<path d="M0 ${HZ} C240 ${HZ - 34} 760 ${HZ - 34} 1000 ${HZ} L1000 ${H} L0 ${H} Z" fill="url(#floor)"/>
<path d="M0 ${HZ} C240 ${HZ - 34} 760 ${HZ - 34} 1000 ${HZ}" fill="none" stroke="#000" stroke-opacity="0.10" stroke-width="2"/>
<ellipse cx="500" cy="${HZ + 168}" rx="430" ry="240" fill="url(#pool)"/>
<rect width="${W}" height="${H}" fill="url(#keylight)"/>`;
const finish = () => `<rect width="${W}" height="${H}" fill="url(#vignette)"/><rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.85"/>`;

/** Grounded contact shadow: a tight dark core inside a wide soft pool. */
const ground = (cx, cy, rx, ry) => `
<ellipse cx="${cx}" cy="${cy + 8}" rx="${rx * 1.06}" ry="${ry * 1.5}" fill="#1c242e" opacity="0.16" filter="url(#softShadow)"/>
<ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.82}" ry="${ry * 0.66}" fill="#161d26" opacity="0.30" filter="url(#midShadow)"/>`;

/** A bevel: dark hairline under a light hairline. Reads as a real seam. */
const bevel = (d, dark = 0.3, light = 0.22) => `
<path d="${d}" fill="none" stroke="#000000" stroke-opacity="${dark}" stroke-width="3" stroke-linecap="round"/>
<path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="${light}" stroke-width="1.4" stroke-linecap="round" transform="translate(0 1.8)"/>`;

const stitch = (d, o = 0.26) =>
  `<path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="${o}" stroke-width="2.2" stroke-dasharray="8 9" stroke-linecap="round"/>`;

/** Zip: recessed track, metal teeth, slider with a pull. */
function zip(d, pullAt, pullLen = 40, teeth = true) {
  return `
<path d="${d}" fill="none" stroke="#000000" stroke-opacity="0.42" stroke-width="14" stroke-linecap="round"/>
<path d="${d}" fill="none" stroke="url(#hardware)" stroke-width="8" stroke-linecap="round"/>
${teeth ? `<path d="${d}" fill="none" stroke="#0d1116" stroke-opacity="0.5" stroke-width="8" stroke-dasharray="2.5 5" stroke-linecap="butt"/>
<path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="0.4" stroke-width="2.4" stroke-linecap="round" transform="translate(0 -2.4)"/>` : ""}
${pullAt ? `<g transform="translate(${pullAt[0]} ${pullAt[1]})">
  <rect x="-11" y="-9" width="22" height="18" rx="4" fill="url(#hardware)"/>
  <rect x="-11" y="-9" width="22" height="18" rx="4" fill="none" stroke="#000" stroke-opacity="0.3" stroke-width="1.5"/>
  <rect x="-5" y="6" width="10" height="${pullLen}" rx="5" fill="url(#hardware)"/>
  <rect x="-2" y="14" width="4" height="${Math.max(6, pullLen - 20)}" rx="2" fill="#000" opacity="0.34"/>
</g>` : ""}`;
}

/** Woven brand tab — the only place a logo appears. */
const tab = (x, y, w = 104, h = 28, rot = 0) => `
<g transform="translate(${x} ${y}) rotate(${rot})">
  <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="4" fill="#0b0f14" opacity="0.86"/>
  <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="4" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="1.2"/>
  <rect x="${-w / 2 + 11}" y="-2.4" width="${w * 0.28}" height="4.8" rx="2.4" fill="#f2efe9" opacity="0.92"/>
  <rect x="${-w / 2 + 13 + w * 0.28}" y="-8" width="3" height="16" rx="1.5" fill="#f2efe9" opacity="0.5" transform="rotate(14 ${-w / 2 + 14 + w * 0.28} 0)"/>
  <rect x="${-w / 2 + 22 + w * 0.28}" y="-2.4" width="${w * 0.22}" height="4.8" rx="2.4" fill="#f2efe9" opacity="0.92"/>
</g>`;

/** Adjuster buckle on a webbing strap. */
const buckle = (x, y, w = 46, h = 26, rot = 0) => `
<g transform="translate(${x} ${y}) rotate(${rot})">
  <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="6" fill="url(#hardware)"/>
  <rect x="${-w / 2 + 7}" y="-3" width="${w - 14}" height="6" rx="3" fill="#000" opacity="0.4"/>
</g>`;

/* ========================================================================= */
/* products — real proportions, 78–84% frame height                          */
/* ========================================================================= */

/* ---------- adult backpack: 31 × 46 × 18 cm ---------- */
const AB_BODY = `M212 402 C212 252 304 168 500 168 C696 168 788 252 788 402
  C798 566 810 806 816 952 C822 1032 768 1078 688 1078 L312 1078
  C232 1078 178 1032 184 952 C190 806 202 566 212 402 Z`;
const AB_POCKET = `M288 706 C270 706 258 720 259 738 L274 946
  C277 990 312 1020 357 1020 L643 1020 C688 1020 723 990 726 946
  L741 738 C742 720 730 706 712 706 Z`;

function adultBackpack(_c) {
  return `
${ground(500, 1072, 300, 46)}
<!-- harness behind the body -->
<path d="M372 236 C258 300 214 520 218 760" fill="none" stroke="url(#webbing)" stroke-width="78" stroke-linecap="round"/>
<path d="M628 236 C742 300 786 520 782 760" fill="none" stroke="url(#webbing)" stroke-width="78" stroke-linecap="round"/>
<path d="M372 236 C258 300 214 520 218 760" fill="none" stroke="#fff" stroke-opacity="0.09" stroke-width="26" stroke-linecap="round" transform="translate(-16 0)"/>
<!-- grab handle -->
<path d="M436 186 C436 118 564 118 564 186" fill="none" stroke="url(#webbing)" stroke-width="30" stroke-linecap="round"/>
<path d="M436 186 C436 118 564 118 564 186" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="9" stroke-linecap="round" transform="translate(-3 -3)"/>

<!-- side gusset, drawn first so the face overlaps it -->
<path d="M700 210 C772 268 792 330 788 402 C798 566 810 806 816 952
  C822 1032 768 1078 688 1078 L614 1078 C700 1062 736 1016 731 952
  C725 806 713 566 703 402 C707 330 700 262 700 210 Z" fill="url(#gussetFill)"/>

<path d="${AB_BODY}" fill="url(#bodyFill)"/>
<path d="${AB_BODY}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${AB_BODY}" fill="url(#ao)"/>
<!-- lit shoulder -->
<path d="M212 402 C212 252 304 168 500 168 C578 168 640 182 686 208
  C580 190 386 206 300 288 C258 348 244 640 250 900 C216 892 182 1000 184 952
  C190 806 202 566 212 402 Z" fill="url(#spec)"/>
<path d="${AB_BODY}" fill="url(#rim)"/>

<!-- side bottle pocket -->
<path d="M196 740 C154 752 140 806 146 878 C152 950 178 986 216 992 L206 740 Z" fill="url(#panelFill)"/>
${bevel("M198 748 C164 766 154 812 160 872 C166 934 190 968 214 980", 0.24, 0.16)}

<!-- main compartment zip -->
${zip("M222 448 C330 338 670 338 778 448", [778, 448], 46)}

<!-- front pocket -->
<path d="${AB_POCKET}" fill="url(#panelFill)"/>
<path d="${AB_POCKET}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${AB_POCKET}" fill="url(#ao)" opacity="0.7"/>
<path d="M288 706 C270 706 258 720 259 738 L274 946 C277 968 288 986 305 999
  C290 950 280 800 277 726 C312 712 430 706 500 706 C430 700 320 706 288 706 Z"
  fill="#ffffff" opacity="0.16"/>
${bevel(AB_POCKET, 0.34, 0.18)}
${zip("M266 742 C360 706 640 706 734 742", [734, 742], 36)}
${stitch("M280 992 C370 1014 630 1014 720 992", 0.18)}
${tab(500, 880)}

<!-- compression straps -->
<rect x="196" y="600" width="58" height="16" rx="6" fill="url(#webbing)"/>
${buckle(232, 608, 40, 22)}
<rect x="746" y="600" width="58" height="16" rx="6" fill="url(#webbing)"/>
${buckle(768, 608, 40, 22)}

<!-- base panel -->
<path d="M184 952 C190 806 202 566 212 402 C204 590 192 800 188 940
  C186 1010 240 1052 316 1054 L684 1054 C760 1052 814 1010 812 940
  C808 800 796 590 788 402 C798 566 810 806 816 952
  C822 1032 768 1078 688 1078 L312 1078 C232 1078 178 1032 184 952 Z"
  fill="#000" opacity="0.26"/>
${stitch("M196 972 C320 1006 680 1006 804 972", 0.14)}`;
}

/* ---------- kids backpack: 30 × 42 × 16 cm, rounder ---------- */
function kidsBackpack(_c) {
  const body = `M246 452 C246 306 336 226 500 226 C664 226 754 306 754 452
    C764 596 776 812 782 942 C788 1016 736 1058 662 1058 L338 1058
    C264 1058 212 1016 218 942 C224 812 236 596 246 452 Z`;
  const pocket = `M316 716 C300 716 289 729 290 745 L302 928
    C305 966 336 992 376 992 L624 992 C664 992 695 966 698 928
    L710 745 C711 729 700 716 684 716 Z`;
  return `
${ground(500, 1052, 268, 42)}
<path d="M386 292 C288 350 250 552 254 772" fill="none" stroke="url(#webbing)" stroke-width="72" stroke-linecap="round"/>
<path d="M614 292 C712 350 750 552 746 772" fill="none" stroke="url(#webbing)" stroke-width="72" stroke-linecap="round"/>
<path d="M444 244 C444 184 556 184 556 244" fill="none" stroke="url(#webbing)" stroke-width="28" stroke-linecap="round"/>

<path d="M676 268 C736 320 758 386 754 452 C764 596 776 812 782 942
  C788 1016 736 1058 662 1058 L598 1058 C672 1044 704 1004 699 942
  C693 812 681 596 671 452 C675 386 676 316 676 268 Z" fill="url(#gussetFill)"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M246 452 C246 306 336 226 500 226 C570 226 626 240 668 264
  C572 246 402 262 326 336 C288 392 276 660 282 890 C250 882 214 986 218 942
  C224 812 236 596 246 452 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>

<!-- accent as a LOW colour block: a top block reads as a face -->
<clipPath id="kidsClip"><path d="${body}"/></clipPath>
<g clip-path="url(#kidsClip)">
  <path d="M200 1000 L800 1000 L800 1080 L200 1080 Z" fill="url(#accentFill)"/>
  <path d="M200 998 C340 968 660 968 800 998 L800 1010 C660 980 340 980 200 1010 Z" fill="url(#accentFill)"/>
</g>
${bevel("M214 1002 C350 972 650 972 786 1002", 0.26, 0.2)}

${zip("M258 500 C360 402 640 402 742 500", [742, 500], 40)}

<path d="${pocket}" fill="url(#panelFill)"/>
<path d="${pocket}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${pocket}" fill="url(#ao)" opacity="0.65"/>
${bevel(pocket, 0.32, 0.18)}
${zip("M296 750 C380 718 620 718 704 750", [704, 750], 32)}
${tab(500, 862, 96, 26)}

<!-- reflective trim -->
<rect x="352" y="944" width="296" height="10" rx="5" fill="#f2efe9" opacity="0.55"/>
<!-- name-tag window -->
<rect x="614" y="784" width="76" height="50" rx="6" fill="#0b0f14" opacity="0.34"/>
<rect x="621" y="791" width="62" height="36" rx="4" fill="#f2efe9" opacity="0.7"/>`;
}

/* ---------- bottle: straight-sided sports bottle, not a decanter ---------- */
function bottle(c, kids = false) {
  const bodyTop = 300, bodyBot = 1096;
  const x0 = 372, x1 = 628;
  const body = `M${x0} ${bodyTop + 60}
    C${x0} ${bodyTop + 12} ${x0 + 44} ${bodyTop - 12} ${x0 + 62} ${bodyTop - 26}
    L${x1 - 62} ${bodyTop - 26} C${x1 - 44} ${bodyTop - 12} ${x1} ${bodyTop + 12} ${x1} ${bodyTop + 60}
    L${x1} ${bodyBot - 46} C${x1} ${bodyBot - 12} ${x1 - 30} ${bodyBot} ${x1 - 62} ${bodyBot}
    L${x0 + 62} ${bodyBot} C${x0 + 30} ${bodyBot} ${x0} ${bodyBot - 12} ${x0} ${bodyBot - 46} Z`;
  return `
${ground(500, 1092, 148, 30)}
<!-- neck -->
<rect x="434" y="212" width="132" height="82" rx="10" fill="url(#panelFill)"/>
<rect x="434" y="212" width="30" height="82" fill="#fff" opacity="0.22"/>
<rect x="548" y="212" width="18" height="82" fill="#000" opacity="0.22"/>
<!-- cap: wide, ridged, with a carry loop -->
<rect x="416" y="${kids ? 108 : 122}" width="168" height="${kids ? 108 : 96}" rx="14" fill="url(#panelFill)"/>
<rect x="416" y="${kids ? 108 : 122}" width="168" height="${kids ? 108 : 96}" rx="14" fill="url(#rim)"/>
<rect x="428" y="${kids ? 122 : 136}" width="34" height="${kids ? 80 : 68}" rx="10" fill="#fff" opacity="0.24"/>
${[0, 1, 2, 3, 4].map((i) => `<rect x="${430 + i * 30}" y="${kids ? 190 : 192}" width="12" height="${kids ? 22 : 22}" rx="5" fill="#000" opacity="0.2"/>`).join("")}
${bevel(`M416 ${kids ? 200 : 202} L584 ${kids ? 200 : 202}`, 0.3, 0.2)}
<path d="M584 ${kids ? 132 : 146} C644 ${kids ? 132 : 146} 644 ${kids ? 190 : 200} 584 ${kids ? 190 : 200}"
  fill="none" stroke="url(#hardware)" stroke-width="15" stroke-linecap="round"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<!-- steel specular: two hard stripes, one wide one narrow -->
<path d="M398 340 C390 560 390 880 400 1058 C416 1080 434 1084 438 1078
  C424 880 424 560 434 336 Z" fill="#ffffff" opacity="0.42"/>
<path d="M452 330 C446 560 446 880 454 1064 L466 1058 C458 880 458 560 466 328 Z"
  fill="#ffffff" opacity="0.16"/>
<path d="M576 350 C584 580 584 870 576 1046 L594 1032 C602 860 602 580 594 350 Z"
  fill="#ffffff" opacity="0.14"/>
<path d="${body}" fill="url(#rim)"/>
<path d="${body}" fill="url(#ao)" opacity="0.7"/>

<!-- printed band -->
<clipPath id="bottleClip"><path d="${body}"/></clipPath>
<g clip-path="url(#bottleClip)">
  <rect x="360" y="660" width="280" height="210" fill="url(#accentFill)"/>
  <rect x="360" y="660" width="42" height="210" fill="#fff" opacity="0.26"/>
  <rect x="596" y="660" width="44" height="210" fill="#000" opacity="0.2"/>
  <rect x="360" y="660" width="280" height="210" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
</g>
${bevel("M372 660 L628 660", 0.22, 0.16)}
${bevel("M372 870 L628 870", 0.22, 0.16)}
${tab(500, 765, 108, 28)}
<!-- base -->
<path d="M${x0} ${bodyBot - 60} L${x1} ${bodyBot - 60} L${x1} ${bodyBot - 46}
  C${x1} ${bodyBot - 12} ${x1 - 30} ${bodyBot} ${x1 - 62} ${bodyBot}
  L${x0 + 62} ${bodyBot} C${x0 + 30} ${bodyBot} ${x0} ${bodyBot - 12} ${x0} ${bodyBot - 46} Z"
  fill="#000" opacity="0.24"/>`;
}
const kidsBottle = (c) => bottle(c, true);

/* ---------- insulated lunch box: soft cooler, 21 × 16 × 15 cm ---------- */
function lunchBox(_c) {
  const body = `M168 452 C168 412 202 384 250 384 L750 384 C798 384 832 412 832 452
    L842 866 C846 934 800 976 736 976 L264 976 C200 976 154 934 158 866 Z`;
  return `
${ground(500, 970, 342, 40)}
<path d="M400 388 C400 268 600 268 600 388" fill="none" stroke="url(#webbing)" stroke-width="34" stroke-linecap="round"/>
<path d="M400 388 C400 268 600 268 600 388" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="11" stroke-linecap="round" transform="translate(-4 -4)"/>
<rect x="452" y="286" width="96" height="34" rx="12" fill="url(#panelFill)"/>

<path d="M746 396 C806 420 832 424 832 452 L842 866 C846 934 800 976 736 976
  L662 976 C742 962 776 928 772 866 L762 452 C762 424 746 412 746 396 Z" fill="url(#gussetFill)"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M168 452 C168 412 202 384 250 384 L620 384 C356 400 226 430 212 476
  C196 570 196 800 212 940 C176 916 154 890 158 866 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>

<!-- lid seam runs the full perimeter -->
${bevel("M162 588 C300 552 700 552 838 588", 0.36, 0.22)}
${zip("M164 616 C304 578 696 578 836 616", [836, 616], 42)}
${stitch("M160 658 C300 626 700 626 840 658", 0.14)}

<!-- front panel -->
<path d="M262 700 C262 682 276 668 296 668 L704 668 C724 668 738 682 738 700
  L734 892 C733 916 715 932 690 932 L310 932 C285 932 267 916 266 892 Z"
  fill="url(#accentFill)"/>
<path d="M262 700 C262 682 276 668 296 668 L704 668 C724 668 738 682 738 700
  L734 892 C733 916 715 932 690 932 L310 932 C285 932 267 916 266 892 Z"
  fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
${bevel("M266 690 C380 668 620 668 734 690", 0.3, 0.24)}
${tab(500, 812)}
<path d="M158 866 C154 934 200 976 264 976 L736 976 C800 976 846 934 842 866
  C838 926 792 950 728 950 L272 950 C208 950 162 926 158 866 Z" fill="#000" opacity="0.24"/>`;
}

/* ---------- laptop bag / briefcase: 39 × 29 × 11 cm ---------- */
function laptopBag(_c) {
  const body = `M148 412 C148 382 176 358 212 358 L788 358 C824 358 852 382 852 412
    L852 878 C852 922 818 950 776 950 L224 950 C182 950 148 922 148 878 Z`;
  const flap = `M148 412 C148 382 176 358 212 358 L788 358 C824 358 852 382 852 412
    L852 636 C852 674 818 700 776 700 L224 700 C182 700 148 674 148 636 Z`;
  return `
${ground(500, 946, 352, 38)}
<path d="M430 362 C430 268 570 268 570 362" fill="none" stroke="url(#webbing)" stroke-width="26" stroke-linecap="round"/>
<rect x="456" y="276" width="88" height="30" rx="11" fill="url(#panelFill)"/>
<!-- detachable shoulder strap draped right -->
<path d="M846 470 C930 546 950 700 916 856" fill="none" stroke="url(#webbing)" stroke-width="30" stroke-linecap="round" opacity="0.85"/>
${buckle(900, 640, 44, 24, 8)}

<path d="M780 372 C830 392 852 392 852 412 L852 878 C852 922 818 950 776 950
  L706 950 C766 940 792 916 792 878 L792 412 C792 392 780 384 780 372 Z" fill="url(#gussetFill)"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="${body}" fill="url(#rim)"/>
${stitch("M166 906 C320 934 680 934 834 906", 0.14)}
${zip("M180 790 C330 764 670 764 820 790", [820, 790], 32)}

<path d="${flap}" fill="url(#panelFill)"/>
<path d="${flap}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="M148 412 C148 382 176 358 212 358 L640 358 C368 372 206 392 190 428
  C176 494 176 580 184 660 C160 652 148 654 148 636 Z" fill="url(#spec)"/>
<path d="${flap}" fill="url(#rim)"/>
${bevel("M152 676 C320 706 680 706 848 676", 0.4, 0.24)}
${stitch("M162 652 C320 680 680 680 838 652", 0.16)}

<g>
  <rect x="306" y="662" width="66" height="82" rx="9" fill="url(#hardware)"/>
  <rect x="320" y="686" width="38" height="10" rx="5" fill="#000" opacity="0.36"/>
  <rect x="628" y="662" width="66" height="82" rx="9" fill="url(#hardware)"/>
  <rect x="642" y="686" width="38" height="10" rx="5" fill="#000" opacity="0.36"/>
</g>
${tab(500, 546)}`;
}

/* ---------- duffle: 55 × 30 × 28 cm — wide and low ---------- */
function duffle(_c) {
  const body = `M104 566 C104 500 156 452 244 448 L756 448 C844 452 896 500 896 566
    L896 810 C896 878 838 918 752 918 L248 918 C162 918 104 878 104 810 Z`;
  return `
${ground(500, 914, 388, 40)}
<path d="M244 458 C120 530 100 700 148 862" fill="none" stroke="url(#webbing)" stroke-width="30" stroke-linecap="round" opacity="0.9"/>
${buckle(140, 720, 46, 26, -78)}

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M104 566 C104 500 156 452 244 448 L640 448 C286 470 150 512 130 570
  C110 660 110 790 134 878 C114 862 104 838 104 810 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>

<!-- rounded end panel -->
<path d="M756 448 C844 452 896 500 896 566 L896 810 C896 878 838 918 752 918
  L690 918 C776 904 820 866 820 806 L820 570 C820 508 792 464 726 450 Z"
  fill="url(#gussetFill)"/>
<ellipse cx="856" cy="686" rx="40" ry="212" fill="#ffffff" opacity="0.06"/>
${bevel("M818 476 C852 520 856 556 856 592 L856 782 C856 824 846 866 818 894", 0.24, 0.14)}

${zip("M126 512 C300 456 700 456 874 512", [874, 512], 46)}
${stitch("M118 862 C300 900 700 900 882 862", 0.14)}

<!-- twin handles with a grip wrap -->
<path d="M356 462 C356 336 434 306 434 306" fill="none" stroke="url(#webbing)" stroke-width="26" stroke-linecap="round"/>
<path d="M644 462 C644 336 566 306 566 306" fill="none" stroke="url(#webbing)" stroke-width="26" stroke-linecap="round"/>
<rect x="422" y="292" width="156" height="42" rx="16" fill="url(#panelFill)"/>
<rect x="422" y="292" width="156" height="42" rx="16" fill="url(#rim)"/>
${[0, 1, 2, 3].map((i) => `<rect x="${446 + i * 30}" y="300" width="8" height="26" rx="4" fill="#000" opacity="0.16"/>`).join("")}

<!-- end pocket -->
${zip("M676 588 C676 686 676 760 676 812", [676, 812], 30)}
${tab(300, 700)}`;
}

/* ---------- tote: 40 × 36 × 14 cm ---------- */
function tote(_c) {
  const body = `M186 448 L814 448 L776 936 C772 976 738 1004 694 1004 L306 1004
    C262 1004 228 976 224 936 Z`;
  return `
${ground(500, 1000, 300, 38)}
<path d="M318 452 C318 214 682 214 682 452" fill="none" stroke="url(#webbing)" stroke-width="28" stroke-linecap="round"/>
<path d="M318 452 C318 214 682 214 682 452" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="9" stroke-linecap="round" transform="translate(-4 -3)"/>

<path d="M760 448 L814 448 L776 936 C772 976 738 1004 694 1004 L622 1004
  C690 992 716 968 720 936 Z" fill="url(#gussetFill)"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M186 448 L620 448 C340 470 250 498 242 536 C228 640 232 856 252 976
  C238 966 226 952 224 936 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>
${bevel("M192 512 L808 512", 0.2, 0.16)}
${stitch("M232 956 C340 984 660 984 768 956", 0.14)}

<path d="M282 706 L718 706 L702 892 C700 914 686 928 662 928 L338 928
  C314 928 300 914 298 892 Z" fill="url(#accentFill)"/>
${bevel("M286 716 C400 700 600 700 714 716", 0.24, 0.2)}
${tab(500, 818)}`;
}

/* ---------- sling: 27 × 16 × 8 cm ---------- */
function sling(_c) {
  const body = `M212 528 C212 480 254 444 314 444 L686 444 C746 444 788 480 788 528
    L800 796 C806 852 758 892 696 892 L304 892 C242 892 194 852 200 796 Z`;
  return `
${ground(500, 888, 306, 34)}
<path d="M290 462 C214 330 152 226 106 152" fill="none" stroke="url(#webbing)" stroke-width="42" stroke-linecap="round"/>
<path d="M290 462 C214 330 152 226 106 152" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="14" stroke-linecap="round" transform="translate(-8 4)"/>
${buckle(206, 330, 54, 30, 56)}

<path d="M714 452 C760 468 788 490 788 528 L800 796 C806 852 758 892 696 892
  L636 892 C706 880 742 848 738 796 L726 528 C726 490 714 470 714 452 Z" fill="url(#gussetFill)"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M212 528 C212 480 254 444 314 444 L620 444 C348 462 240 490 232 540
  C222 630 224 792 240 876 C214 862 196 830 200 796 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>
${zip("M218 508 C330 462 670 462 782 508", [782, 508], 34)}
<path d="M280 636 L720 636 L712 828 C711 848 698 860 678 860 L322 860
  C302 860 289 848 288 828 Z" fill="url(#panelFill)"/>
${bevel("M284 646 C400 626 600 626 716 646", 0.3, 0.18)}
${zip("M296 668 C390 646 610 646 704 668", [704, 668], 26)}
${tab(500, 780, 96, 26)}`;
}

/* ---------- pencil case: 21 × 8 × 7 cm ---------- */
function pencilCase(_c) {
  const body = `M148 570 C148 512 204 470 282 470 L718 470 C796 470 852 512 852 570
    L852 726 C852 784 796 826 718 826 L282 826 C204 826 148 784 148 726 Z`;
  return `
${ground(500, 822, 344, 30)}
<path d="M700 476 C790 494 852 528 852 570 L852 726 C852 784 796 826 718 826
  L660 826 C744 812 792 780 792 726 L792 570 C792 528 748 496 700 476 Z" fill="url(#gussetFill)"/>
<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M148 570 C148 512 204 470 282 470 L640 470 C300 490 178 524 168 578
  C160 640 162 730 176 800 C158 782 148 756 148 726 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>
${zip("M160 552 C280 494 720 494 840 552", [840, 552], 36)}
<path d="M212 664 L788 664 L784 760 C783 778 770 788 750 788 L250 788
  C230 788 217 778 216 760 Z" fill="url(#accentFill)"/>
${bevel("M216 674 C360 656 640 656 784 674", 0.26, 0.2)}
${tab(500, 726, 100, 26)}`;
}

/* ---------- bundle: three objects at honest relative scale ---------- */
function bundleShot(c, little = true) {
  const bagInner = little ? kidsBackpack(c) : adultBackpack(c);
  const boxC = { ...c, body: c.accent, accent: c.body, material: "gloss" };
  const btlC = { ...c, body: shade(c.body, -0.12), material: "steel" };
  return `
${ground(500, 1064, 420, 40)}
<g transform="translate(-118 178) scale(0.78)">${bagInner}</g>
<g transform="translate(392 322) scale(0.5)">${lunchBox(boxC)}</g>
<g transform="translate(486 400) scale(0.44)">${bottle(btlC)}</g>`;
}
const bundleLittle = (c) => bundleShot(c, true);
const bundleBig = (c) => bundleShot(c, false);


/* ---------- bifold wallet: 11 x 9.5 cm closed ---------- */
function wallet(c) {
  const body = `M196 402 C196 372 222 350 258 350 L742 350 C778 350 804 372 804 402
    L804 858 C804 890 778 912 742 912 L258 912 C222 912 196 890 196 858 Z`;
  return `
${ground(500, 908, 330, 30)}
<path d="M214 372 C214 346 238 326 272 326 L756 326 C790 326 814 346 814 372
  L814 848 L790 848 L790 392 C790 366 766 348 734 348 L250 348 Z"
  fill="url(#gussetFill)"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" opacity="0.5" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M196 402 C196 372 222 350 258 350 L620 350 C330 366 220 392 210 432
  C200 520 200 760 214 886 C202 872 196 866 196 858 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>

<path d="M500 350 L500 912" stroke="#000" stroke-opacity="0.26" stroke-width="6"/>
<path d="M506 350 L506 912" stroke="#fff" stroke-opacity="0.16" stroke-width="2.5"/>

${stitch("M228 380 L772 380", 0.24)}
${stitch("M228 882 L772 882", 0.2)}
${stitch("M226 380 L226 882", 0.18)}
${stitch("M774 380 L774 882", 0.18)}

<rect x="556" y="418" width="212" height="14" rx="5" fill="${shade(c.accent, 0.3)}" opacity="0.9"/>
<rect x="556" y="440" width="212" height="14" rx="5" fill="${shade(c.accent, 0.05)}" opacity="0.9"/>
${tab(348, 640, 96, 26)}`;
}

/* ---------- card holder: slimmer, single panel ---------- */
function cardHolder(c) {
  const body = `M228 470 C228 442 254 420 288 420 L712 420 C746 420 772 442 772 470
    L772 800 C772 830 746 850 712 850 L288 850 C254 850 228 830 228 800 Z`;
  return `
${ground(500, 846, 288, 26)}
<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" opacity="0.45" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M228 470 C228 442 254 420 288 420 L600 420 C350 434 250 458 242 494
  C234 566 234 738 246 826 C234 814 228 808 228 800 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>
<path d="M262 560 C262 548 274 540 292 540 L708 540 C726 540 738 548 738 560
  L738 812 C738 828 726 838 708 838 L292 838 C274 838 262 828 262 812 Z"
  fill="url(#panelFill)"/>
${bevel("M266 556 C380 542 620 542 734 556", 0.32, 0.2)}
<rect x="300" y="486" width="188" height="12" rx="5" fill="${shade(c.accent, 0.2)}" opacity="0.85"/>
${tab(500, 690, 92, 24)}`;
}

/* ---------- geometry box: flat hinged tin, 21 x 9 x 3.5 cm ---------- */
function geometryBox(_c) {
  const body = `M120 476 C120 452 142 434 172 434 L828 434 C858 434 880 452 880 476
    L880 774 C880 798 858 816 828 816 L172 816 C142 816 120 798 120 774 Z`;
  return `
${ground(500, 812, 386, 26)}
<path d="M120 476 C120 452 142 434 172 434 L828 434 C858 434 880 452 880 476
  L880 512 L120 512 Z" fill="url(#panelFill)"/>
<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" opacity="0.3" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M120 476 C120 452 142 434 172 434 L640 434 C280 446 142 470 134 500
  C126 560 126 720 138 794 C126 786 120 782 120 774 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>

${bevel("M124 512 L876 512", 0.34, 0.22)}
<rect x="452" y="490" width="96" height="44" rx="8" fill="url(#hardware)"/>
<rect x="470" y="506" width="60" height="10" rx="5" fill="#000" opacity="0.34"/>
<rect x="168" y="498" width="46" height="12" rx="6" fill="url(#hardware)" opacity="0.9"/>
<rect x="786" y="498" width="46" height="12" rx="6" fill="url(#hardware)" opacity="0.9"/>

<path d="M196 578 L804 578 L800 748 C799 764 788 774 770 774 L230 774
  C212 774 201 764 200 748 Z" fill="url(#accentFill)" opacity="0.92"/>
${bevel("M202 588 C360 570 640 570 798 588", 0.24, 0.2)}
${tab(500, 676, 110, 28)}`;
}

/* ---------- structured handbag: top handles, trapezoid body ---------- */
function handbag(_c) {
  const body = `M232 486 L768 486 L806 838 C810 878 778 906 734 906 L266 906
    C222 906 190 878 194 838 Z`;
  return `
${ground(500, 902, 316, 32)}
<path d="M356 490 C356 336 452 318 452 318" fill="none" stroke="url(#webbing)" stroke-width="22" stroke-linecap="round"/>
<path d="M644 490 C644 336 548 318 548 318" fill="none" stroke="url(#webbing)" stroke-width="22" stroke-linecap="round"/>
<path d="M356 490 C356 336 452 318 452 318" fill="none" stroke="#fff" stroke-opacity="0.14" stroke-width="7" stroke-linecap="round" transform="translate(-3 0)"/>
<rect x="444" y="306" width="112" height="30" rx="12" fill="url(#panelFill)"/>
${buckle(390, 486, 40, 20)}
${buckle(610, 486, 40, 20)}

<path d="M712 486 L768 486 L806 838 C810 878 778 906 734 906 L668 906
  C724 892 752 866 748 838 Z" fill="url(#gussetFill)"/>

<path d="${body}" fill="url(#bodyFill)"/>
<path d="${body}" fill="#7f8792" filter="url(#weave)" opacity="0.34" style="mix-blend-mode:overlay"/>
<path d="${body}" fill="url(#ao)"/>
<path d="M232 486 L600 486 C340 504 254 532 248 566 C238 646 242 826 258 890
  C232 878 192 868 194 838 Z" fill="url(#spec)"/>
<path d="${body}" fill="url(#rim)"/>

${bevel("M236 512 L764 512", 0.3, 0.2)}
<rect x="466" y="486" width="68" height="52" rx="10" fill="url(#hardware)"/>
<rect x="482" y="504" width="36" height="10" rx="5" fill="#000" opacity="0.34"/>

<path d="M300 630 L700 630 L694 830 C693 850 680 862 660 862 L340 862
  C320 862 307 850 306 830 Z" fill="url(#panelFill)"/>
${bevel("M304 640 C400 622 600 622 696 640", 0.26, 0.18)}
${tab(500, 744)}
<rect x="248" y="896" width="42" height="16" rx="7" fill="url(#hardware)" opacity="0.85"/>
<rect x="710" y="896" width="42" height="16" rx="7" fill="url(#hardware)" opacity="0.85"/>`;
}

const SHAPES = {
  "kids-backpack": kidsBackpack,
  "adult-backpack": adultBackpack,
  "laptop-bag": laptopBag,
  "travel-bag": duffle,
  "lunch-box": lunchBox,
  bottle: bottle,
  "kids-bottle": kidsBottle,
  tote: tote,
  sling: sling,
  "pencil-case": pencilCase,
  "bundle-little": bundleLittle,
  "bundle-big": bundleBig,
  wallet: wallet,
  "card-holder": cardHolder,
  "geometry-box": geometryBox,
  handbag: handbag,
};

/** Material per shape, drives the highlight strength in defs(). */
const MATERIAL = {
  "kids-backpack": "fabric",
  "adult-backpack": "fabric",
  "laptop-bag": "fabric",
  "travel-bag": "fabric",
  "lunch-box": "gloss",
  bottle: "steel",
  "kids-bottle": "steel",
  tote: "fabric",
  sling: "fabric",
  "pencil-case": "fabric",
  "bundle-little": "fabric",
  "bundle-big": "fabric",
  wallet: "leather",
  "card-holder": "leather",
  "geometry-box": "gloss",
  handbag: "leather",
};

/* ========================================================================= */
/* role compositions                                                         */
/* ========================================================================= */

function compose(shapeKey, c, role) {
  const draw = SHAPES[shapeKey] ?? adultBackpack;
  const art = draw(c);

  if (role === "angled") {
    return `${backdrop()}
<g transform="translate(500 640) rotate(-7) skewY(1.8) scale(0.9) translate(-500 -640)">${art}</g>
${finish()}`;
  }
  if (role === "detail") {
    return `${backdrop()}
<g transform="translate(500 600) scale(1.85) translate(-500 -742)">${art}</g>
<rect width="${W}" height="${H}" fill="url(#keylight)" opacity="0.45"/>
${finish()}`;
  }
  if (role === "interior") {
    return `${backdrop()}
${ground(500, 1072, 296, 44)}
<path d="M372 236 C258 300 214 520 218 760" fill="none" stroke="url(#webbing)" stroke-width="78" stroke-linecap="round"/>
<path d="M628 236 C742 300 786 520 782 760" fill="none" stroke="url(#webbing)" stroke-width="78" stroke-linecap="round"/>
<path d="${AB_BODY}" fill="url(#bodyFill)"/>
<path d="${AB_BODY}" fill="#7f8792" filter="url(#weave)" style="mix-blend-mode:overlay"/>
<path d="${AB_BODY}" fill="url(#ao)"/>
<path d="${AB_BODY}" fill="url(#rim)"/>
<!-- opening, inset far enough that the bag keeps its silhouette -->
<path d="M292 424 C292 322 366 266 500 266 C634 266 708 322 708 424
  C716 498 724 566 728 640 C670 596 578 578 500 578 C422 578 330 596 272 640
  C276 566 284 498 292 424 Z" fill="url(#innerDark)"/>
${bevel("M292 424 C292 322 366 266 500 266 C634 266 708 322 708 424", 0.42, 0.2)}
<path d="M316 442 C316 356 382 310 500 310 C618 310 684 356 684 442
  C690 506 696 560 700 618 C650 582 570 566 500 566 C430 566 350 582 300 618
  C304 560 310 506 316 442 Z" fill="url(#lining)"/>
<path d="M316 442 C316 356 382 310 500 310 C548 310 588 316 620 328
  C534 318 400 334 356 386 C334 432 326 528 330 596 C312 606 304 612 300 618
  C304 560 310 506 316 442 Z" fill="#ffffff" opacity="0.16"/>
<!-- suspended laptop sleeve: stops short of the base, which is the point -->
<rect x="366" y="392" width="268" height="180" rx="9" fill="${shade(c.lining, -0.36)}"/>
<rect x="366" y="392" width="268" height="22" rx="9" fill="#000" opacity="0.32"/>
<rect x="366" y="392" width="268" height="180" rx="9" fill="none" stroke="#000" stroke-opacity="0.3" stroke-width="3"/>
${stitch("M380 416 L620 416", 0.2)}
${tab(500, 484, 88, 24)}
<!-- organiser slots -->
<rect x="330" y="448" width="26" height="124" rx="7" fill="${shade(c.lining, -0.2)}"/>
<rect x="644" y="448" width="26" height="124" rx="7" fill="${shade(c.lining, -0.2)}"/>
<rect x="330" y="448" width="26" height="9" rx="4.5" fill="#000" opacity="0.28"/>
<rect x="644" y="448" width="26" height="9" rx="4.5" fill="#000" opacity="0.28"/>
<path d="${AB_POCKET}" fill="url(#panelFill)"/>
<path d="${AB_POCKET}" fill="url(#ao)" opacity="0.7"/>
${bevel(AB_POCKET, 0.34, 0.18)}
${zip("M266 742 C360 706 640 706 734 742", [734, 742], 36)}
${tab(500, 880)}
${finish()}`;
  }
  if (role === "scale") {
    const rule = (d) => `<path d="${d}" stroke="${c.rule}" stroke-width="2.5" stroke-linecap="round" fill="none"/>`;
    return `${backdrop()}
<g opacity="0.94">${art}</g>
<g opacity="0.8">
  ${rule("M120 168 L120 1078")}
  ${rule("M104 168 L136 168")}
  ${rule("M104 1078 L136 1078")}
  ${rule("M212 1150 L788 1150")}
  ${rule("M212 1134 L212 1166")}
  ${rule("M788 1134 L788 1166")}
  <circle cx="120" cy="623" r="19" fill="${c.pool}" stroke="${c.rule}" stroke-width="2.5"/>
  <circle cx="500" cy="1150" r="19" fill="${c.pool}" stroke="${c.rule}" stroke-width="2.5"/>
</g>
${finish()}`;
  }
  if (role === "lifestyle") {
    return `
<rect width="${W}" height="${H}" fill="${c.sceneSky}"/>
<rect y="${H * 0.6}" width="${W}" height="${H * 0.4}" fill="${c.sceneFloor}"/>
<rect width="${W}" height="${H}" fill="url(#keylight)" opacity="0.6"/>
<circle cx="${W * 0.76}" cy="${H * 0.2}" r="176" fill="${c.sceneDisc}" opacity="0.94"/>
<rect x="0" y="${H * 0.6 - 3}" width="${W}" height="3" fill="#000" opacity="0.12"/>
<path d="M240 1060 L900 1240 L520 1290 L120 1096 Z" fill="#161d26" opacity="0.22" filter="url(#softShadow)"/>
<g transform="translate(500 660) scale(0.74) translate(-500 -640)">${art}</g>
${finish()}`;
  }
  return `${backdrop()}${art}${finish()}`;
}

const ROLE_SIZE = {
  front: [1400, 1750], angled: [1400, 1750], detail: [1200, 1500],
  interior: [1400, 1750], lifestyle: [1400, 1750], scale: [1400, 1750],
};

/* ========================================================================= */
/* catalogue manifest                                                        */
/* ========================================================================= */

const HARDWARE = "#98a1ac";
/** Lifestyle sets: colour-blocked, deliberately bolder than the studio sweeps. */
const SCENE = {
  little: { sceneSky: "#E9B771", sceneFloor: "#B9713F", sceneDisc: "#2C3642" },
  big: { sceneSky: "#9FB3C0", sceneFloor: "#4E6272", sceneDisc: "#E0A04E" },
};

const CATALOG = [
  { slug: "orbit-kids-backpack", shape: "kids-backpack", world: "little",
    colorways: [
      { name: "Mango", body: "#e0912f", accent: "#2b3440", lining: "#2b3440" },
      { name: "Sky", body: "#79b2cc", accent: "#22303a", lining: "#243642" },
      { name: "Coral", body: "#d55d47", accent: "#2f2a28", lining: "#3a1d16" },
    ] },
  { slug: "sprout-preschool-backpack", shape: "kids-backpack", world: "little",
    colorways: [
      { name: "Sage", body: "#8ba687", accent: "#2f3a2e", lining: "#2f3a2e" },
      { name: "Coral", body: "#dc6d56", accent: "#33261f", lining: "#3a1d16" },
    ] },
  { slug: "recess-lunch-bag", shape: "lunch-box", world: "little",
    colorways: [
      { name: "Sky", body: "#84bcd4", accent: "#22303a", lining: "#e8eef1" },
      { name: "Mango", body: "#e5a039", accent: "#2b3440", lining: "#f2ece2" },
    ] },
  { slug: "keep-insulated-lunch-box", shape: "lunch-box", world: "little",
    colorways: [
      { name: "Slate", body: "#4a545f", accent: "#e0912f", lining: "#dfe5e9" },
      { name: "Sage", body: "#87a284", accent: "#f0eadf", lining: "#e6ebe5" },
    ] },
  { slug: "pip-kids-bottle", shape: "kids-bottle", world: "little",
    colorways: [
      { name: "Coral", body: "#dc6d56", accent: "#f2ece2", lining: "#3a1d16" },
      { name: "Sky", body: "#84bcd4", accent: "#22303a", lining: "#243642" },
      { name: "Mango", body: "#e5a039", accent: "#2b3440", lining: "#3a2a14" },
    ] },
  { slug: "line-up-pencil-case", shape: "pencil-case", world: "little",
    colorways: [
      { name: "Ink", body: "#2c343e", accent: "#e0912f", lining: "#3a424c" },
      { name: "Coral", body: "#d96a52", accent: "#f2ece2", lining: "#3a1d16" },
    ] },
  { slug: "playground-backpack", shape: "kids-backpack", world: "little",
    colorways: [
      { name: "Ink", body: "#333c48", accent: "#e0912f", lining: "#414b57" },
      { name: "Sky", body: "#79b2cc", accent: "#22303a", lining: "#243642" },
    ] },
  { slug: "first-bell-school-set", shape: "bundle-little", world: "little",
    colorways: [
      { name: "Mango", body: "#e0912f", accent: "#7bb0c8", lining: "#2b3440" },
      { name: "Sky", body: "#79b2cc", accent: "#e0912f", lining: "#243642" },
    ] },

  { slug: "meridian-laptop-backpack", shape: "adult-backpack", world: "big",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
      { name: "Stone", body: "#8a8478", accent: "#2b3440", lining: "#4a473f" },
      { name: "Slate", body: "#4b5661", accent: "#22303a", lining: "#39434f" },
    ] },
  { slug: "commuter-everyday-backpack", shape: "adult-backpack", world: "big",
    colorways: [
      { name: "Slate", body: "#4b5661", accent: "#22303a", lining: "#2f3a44" },
      { name: "Sage", body: "#798e76", accent: "#252d38", lining: "#38413a" },
    ] },
  { slug: "folio-laptop-bag", shape: "laptop-bag", world: "big",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
      { name: "Stone", body: "#8a8478", accent: "#2b3440", lining: "#4a473f" },
    ] },
  { slug: "brief-office-bag", shape: "laptop-bag", world: "big",
    colorways: [
      { name: "Espresso", body: "#4b3a2f", accent: "#c9a227", lining: "#5d4a3c" },
      { name: "Ink", body: "#252d38", accent: "#98a1ac", lining: "#3c4854" },
    ] },
  { slug: "transit-travel-backpack", shape: "adult-backpack", world: "big",
    colorways: [
      { name: "Ink", body: "#212831", accent: "#4d8ba7", lining: "#3c4854" },
      { name: "Sage", body: "#728770", accent: "#252d38", lining: "#38413a" },
    ] },
  { slug: "haul-duffle-40", shape: "travel-bag", world: "big",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
      { name: "Stone", body: "#8a8478", accent: "#2b3440", lining: "#4a473f" },
    ] },
  { slug: "shift-sling", shape: "sling", world: "big",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
      { name: "Slate", body: "#4b5661", accent: "#22303a", lining: "#39434f" },
    ] },
  { slug: "market-tote", shape: "tote", world: "big",
    colorways: [
      { name: "Stone", body: "#8a8478", accent: "#2f3a46", lining: "#4a473f" },
      { name: "Ink", body: "#2c343e", accent: "#9fc9db", lining: "#3c4854" },
    ] },
  { slug: "level-insulated-bottle", shape: "bottle", world: "big",
    colorways: [
      { name: "Slate", body: "#5a666f", accent: "#22303a", lining: "#39434f" },
      { name: "Sage", body: "#798e76", accent: "#f0eadf", lining: "#38413a" },
    ] },
  { slug: "desk-to-door-set", shape: "bundle-big", world: "big",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
    ] },
  { slug: "set-square-geometry-box", shape: "geometry-box", world: "little",
    colorways: [
      { name: "Ink", body: "#2c343e", accent: "#e0912f", lining: "#3a424c" },
      { name: "Sky", body: "#79b2cc", accent: "#22303a", lining: "#243642" },
      { name: "Coral", body: "#d96a52", accent: "#f2ece2", lining: "#3a1d16" },
    ] },
  { slug: "fold-bifold-wallet", shape: "wallet", world: "big",
    colorways: [
      { name: "Espresso", body: "#4b3a2f", accent: "#c9a227", lining: "#6b5443" },
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
      { name: "Tan", body: "#a9825c", accent: "#3a2c22", lining: "#7c5f42" },
    ] },
  { slug: "pocket-card-holder", shape: "card-holder", world: "big",
    colorways: [
      { name: "Ink", body: "#252d38", accent: "#98a1ac", lining: "#3c4854" },
      { name: "Tan", body: "#a9825c", accent: "#3a2c22", lining: "#7c5f42" },
    ] },
  { slug: "carry-all-handbag", shape: "handbag", world: "big",
    colorways: [
      { name: "Tan", body: "#a9825c", accent: "#3a2c22", lining: "#7c5f42" },
      { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" },
      { name: "Sage", body: "#798e76", accent: "#252d38", lining: "#38413a" },
    ] },
  { slug: "daybreak-shoulder-bag", shape: "handbag", world: "big",
    colorways: [
      { name: "Stone", body: "#8a8478", accent: "#2b3440", lining: "#4a473f" },
      { name: "Espresso", body: "#4b3a2f", accent: "#c9a227", lining: "#6b5443" },
    ] },
];

const ROLES_BY_SHAPE = {
  "kids-backpack": ["front", "angled", "interior", "detail", "scale", "lifestyle"],
  "adult-backpack": ["front", "angled", "interior", "detail", "scale", "lifestyle"],
  "laptop-bag": ["front", "angled", "detail", "scale", "lifestyle"],
  "travel-bag": ["front", "angled", "detail", "scale", "lifestyle"],
  "lunch-box": ["front", "angled", "detail", "scale", "lifestyle"],
  bottle: ["front", "angled", "detail", "scale", "lifestyle"],
  "kids-bottle": ["front", "angled", "detail", "scale", "lifestyle"],
  tote: ["front", "angled", "detail", "scale", "lifestyle"],
  sling: ["front", "angled", "detail", "scale", "lifestyle"],
  "pencil-case": ["front", "angled", "detail", "lifestyle"],
  "bundle-little": ["front", "angled", "lifestyle"],
  "bundle-big": ["front", "angled", "lifestyle"],
  wallet: ["front", "angled", "detail", "scale", "lifestyle"],
  "card-holder": ["front", "angled", "detail", "lifestyle"],
  "geometry-box": ["front", "angled", "detail", "scale", "lifestyle"],
  handbag: ["front", "angled", "detail", "scale", "lifestyle"],
};

const kebab = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function backdropFor(entry, cw) {
  const seed = (entry.slug.length * 7 + cw.name.length * 3) % 97;
  return pickBackdrop(cw.body, entry.world, seed);
}

function svgFor(entry, cw, role) {
  const bd = backdropFor(entry, cw);
  const c = {
    body: cw.body, accent: cw.accent, lining: cw.lining, hardware: HARDWARE,
    material: MATERIAL[entry.shape] ?? "fabric",
    seed: (entry.slug.length * 13 + cw.name.length * 7 + role.length) % 97,
    wall: bd.wall, floor: bd.floor, pool: bd.pool,
    rule: shade(bd.wall, -0.42),
    ...SCENE[entry.world],
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
${defs(c)}
${compose(entry.shape, c, role)}
</svg>`;
}

async function main() {
  const outRoot = path.join(PUBLIC, "products");
  await mkdir(outRoot, { recursive: true });

  // Merge into the existing manifest rather than replacing it — the 3D
  // renderer owns most entries now.
  const manifestPath = path.join(ROOT, "src", "data", "generated", "media-manifest.json");
  const manifest = existsSync(manifestPath)
    ? JSON.parse(await readFile(manifestPath, "utf8"))
    : {};
  let count = 0;

  for (const entry of CATALOG) {
    // Only clear the products THIS script owns. Wiping public/products wholesale
    // would delete the 3D renders, which are produced by scripts/3d/render.mjs
    // and are the primary imagery for most of the catalogue.
    const dir = path.join(outRoot, entry.slug);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    manifest[entry.slug] = [];
    const roles = ROLES_BY_SHAPE[entry.shape] ?? ["front", "angled", "detail"];

    for (const cw of entry.colorways) {
      const cwSlug = kebab(cw.name);
      for (const role of roles) {
        const svg = svgFor(entry, cw, role);
        const [ow, oh] = ROLE_SIZE[role] ?? [1400, 1750];
        const file = `${cwSlug}-${role}.webp`;
        await sharp(Buffer.from(svg), { density: 200 })
          .resize(ow, oh, { fit: "fill" })
          .webp({ quality: 84, effort: 4 })
          .toFile(path.join(dir, file));
        manifest[entry.slug].push({
          id: `${entry.slug}-${cwSlug}-${role}`,
          src: `/products/${entry.slug}/${file}`,
          role, colorName: cw.name, width: ow, height: oh,
          tone: backdropFor(entry, cw).wall,
        });
        count++;
      }
    }
    process.stdout.write(`  ${entry.slug} (${manifest[entry.slug].length})\n`);
  }

  const scenesDir = path.join(PUBLIC, "scenes");
  await rm(scenesDir, { recursive: true, force: true });
  await mkdir(scenesDir, { recursive: true });
  const scenes = [
    { name: "first-bell", entry: { shape: "kids-backpack", world: "little", slug: "s-a" }, cw: { name: "Mango", body: "#e0912f", accent: "#2b3440", lining: "#2b3440" } },
    { name: "last-meeting", entry: { shape: "adult-backpack", world: "big", slug: "s-b" }, cw: { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" } },
    { name: "lunch-hydration", entry: { shape: "lunch-box", world: "little", slug: "s-c" }, cw: { name: "Sky", body: "#84bcd4", accent: "#22303a", lining: "#e8eef1" } },
    { name: "work-commute", entry: { shape: "laptop-bag", world: "big", slug: "s-d" }, cw: { name: "Ink", body: "#252d38", accent: "#4d8ba7", lining: "#3c4854" } },
    { name: "travel", entry: { shape: "travel-bag", world: "big", slug: "s-e" }, cw: { name: "Stone", body: "#8a8478", accent: "#2b3440", lining: "#4a473f" } },
  ];
  for (const s of scenes) {
    const svg = svgFor(s.entry, s.cw, "lifestyle");
    await sharp(Buffer.from(svg), { density: 200 })
      .resize(1600, 2000, { fit: "fill" })
      .webp({ quality: 84, effort: 4 })
      .toFile(path.join(scenesDir, `${s.name}.webp`));
    count++;
  }

  const genDir = path.join(ROOT, "src", "data", "generated");
  await mkdir(genDir, { recursive: true });
  await writeFile(path.join(genDir, "media-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  console.log(`\nGenerated ${count} images across ${CATALOG.length} products + ${scenes.length} scenes.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
