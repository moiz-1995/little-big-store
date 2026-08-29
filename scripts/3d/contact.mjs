/**
 * Contact sheet — lays rendered products side by side so repetition is
 * impossible to miss.
 *
 * Looking at one render at a time hides the thing that matters most: whether
 * the catalogue reads as a range of different objects or as one object in
 * different colours. This tool is how that question gets answered.
 *
 *   node scripts/3d/contact.mjs                       # every product
 *   node scripts/3d/contact.mjs --build=backpack      # one builder's products
 *   node scripts/3d/contact.mjs slug,slug,slug        # a specific set
 *   node scripts/3d/contact.mjs --build=backpack --role=angled
 *
 * Writes to the scratch path printed at the end.
 */
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG_3D } from "../../src/lib/3d/catalog-3d.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const argv = process.argv.slice(2);
const arg = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];

const role = arg("role") ?? "front";
const build = arg("build");
const explicit = argv.find((a) => !a.startsWith("--"));
const CELL = Number(arg("cell") ?? 300);
const out = arg("out") ?? path.join(ROOT, "contact-sheet.png");

let slugs;
if (explicit) slugs = explicit.split(",").filter(Boolean);
else if (build) slugs = CATALOG_3D.filter((e) => e.build === build).map((e) => e.slug);
else slugs = CATALOG_3D.map((e) => e.slug);

const tiles = [];
for (const slug of slugs) {
  const dir = path.join(ROOT, "public/products", slug);
  if (!fs.existsSync(dir)) continue;
  const file = fs.readdirSync(dir).find((f) => f.endsWith(`-${role}.webp`));
  if (file) tiles.push({ slug, file: path.join(dir, file) });
}

if (!tiles.length) {
  console.error(`No renders found for role "${role}"${build ? ` and build "${build}"` : ""}`);
  process.exit(1);
}

const cols = Math.min(6, tiles.length);
const rows = Math.ceil(tiles.length / cols);

const composites = [];
for (let i = 0; i < tiles.length; i++) {
  composites.push({
    input: await sharp(tiles[i].file).resize(CELL, CELL, { fit: "contain" }).toBuffer(),
    left: (i % cols) * CELL,
    top: Math.floor(i / cols) * CELL,
  });
}

await sharp({
  create: {
    width: cols * CELL,
    height: rows * CELL,
    channels: 3,
    background: { r: 20, g: 22, b: 26 },
  },
})
  .composite(composites)
  .png()
  .toFile(out);

console.log(`${tiles.length} x ${role} -> ${out}`);
console.log(tiles.map((t, i) => `${String(i + 1).padStart(2)}. ${t.slug}`).join("\n"));
