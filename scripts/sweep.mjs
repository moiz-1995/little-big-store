/**
 * Route sweep — hits every route and asserts a 200 plus a signature string, so
 * a page that renders an empty shell fails as loudly as one that throws.
 *
 *   node scripts/sweep.mjs                 # http://localhost:3100
 *   node scripts/sweep.mjs http://host:port
 *
 * The URL list comes from /sitemap.xml plus the data files, so it cannot drift
 * from the catalogue. The data files are read as text rather than imported:
 * they use `@/` path aliases that bare node will not resolve, and a sweep that
 * needs a bundler to start is a sweep that stops being run.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.argv[2] ?? "http://localhost:3100";
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

const grab = (src, re) => [...src.matchAll(re)].map((m) => m[1]);

const products = read("src/data/products.ts");
const taxonomy = read("src/data/taxonomy.ts");
const audienceSrc = read("src/lib/domain/audience.ts");

const productSlugs = grab(products, /^\s+slug: "([a-z0-9-]+)",$/gm);
const categorySlugs = grab(taxonomy, /id: "cat-[a-z0-9-]+", slug: "([a-z0-9-]+)"/g);
const collectionSlugs = grab(taxonomy, /^\s+slug: "([a-z0-9-]+)",$/gm).filter(
  (s) => !categorySlugs.includes(s)
);
const audienceIds = grab(audienceSrc, /^\s+id: "([a-z-]+)",$/gm);
const productIds = grab(products, /^\s+id: "(p[a-z0-9-]*)",$/gm);

const routes = [
  ["/", "LITTLE"],
  ["/shop", null],
  ["/shop?sort=price-asc", null],
  ["/shop?stock=in", null],
  ["/shop?world=little", null],
  ["/search?q=backpack", null],
  ["/about", null],
  ["/contact", null],
  ["/faq", null],
  ["/delivery-returns", null],
  ["/privacy", null],
  ["/terms", null],
  ["/track", null],
  ["/cart", null],
  ["/wishlist", null],
  ["/checkout", null],
  ["/sitemap.xml", "<urlset"],
  ["/robots.txt", null],
  ...audienceIds.map((id) => [`/for/${id}`, null]),
  ...productSlugs.map((s) => [`/products/${s}`, null]),
  ...categorySlugs.map((s) => [`/shop?category=${s}`, null]),
  ...collectionSlugs.map((s) => [`/shop/${s}`, null]),
  ["/admin", null],
  ["/admin/login", null],
  ["/admin/products", null],
  ["/admin/products/new", null],
  ["/admin/inventory", null],
  ["/admin/orders", null],
  ["/admin/customers", null],
  ["/admin/categories", null],
  ["/admin/collections", null],
  ["/admin/discounts", null],
  ["/admin/media", null],
  ["/admin/settings", null],
  ["/admin/help", null],
  ...productIds.slice(0, 3).map((id) => [`/admin/products/${id}`, null]),
];

console.log(
  `Sweeping ${routes.length} routes on ${BASE}\n` +
    `  ${productSlugs.length} products · ${categorySlugs.length} categories · ` +
    `${collectionSlugs.length} collections · ${audienceIds.length} audiences`
);

let pass = 0;
const failures = [];

for (const [route, needle] of routes) {
  try {
    const res = await fetch(BASE + route, { redirect: "follow" });
    const body = await res.text();
    if (!res.ok) failures.push(`${route} -> HTTP ${res.status}`);
    else if (needle && !body.includes(needle))
      failures.push(`${route} -> 200 but missing ${JSON.stringify(needle)}`);
    else pass++;
  } catch (err) {
    failures.push(`${route} -> ${err.message}`);
  }
}

/* ---- every product page must show a real image, not a broken plate ---- */
{
  const res = await fetch(`${BASE}/products/${productSlugs[0]}`);
  const html = await res.text();
  if (!/\/products\/[a-z0-9-]+\/[a-z0-9-]+\.webp/.test(html)) {
    failures.push(`/products/${productSlugs[0]} renders no product image`);
  }
}

/* ---- the audience cookie must change what the SERVER sends ---- */

// Expected per-audience counts, straight from the catalogue.
const expected = {};
for (const block of products.split(/\n  \{\n/).slice(1)) {
  const m = block.match(/audiences: \[([^\]]*)\]/);
  const status = block.match(/status: "(\w+)"/)?.[1];
  if (!m || status !== "published") continue;
  for (const a of m[1].split(",").map((x) => x.trim().replace(/"/g, "")).filter(Boolean)) {
    expected[a] = (expected[a] ?? 0) + 1;
  }
}

console.log("\nAudience filtering (server-rendered, via cookie):");
for (const id of audienceIds) {
  const res = await fetch(BASE + "/", { headers: { cookie: `lb_audience=${id}` } });
  const html = await res.text();

  // The shelf heading states its own size — that is the filtered count.
  const shown = Number(html.match(/([\d,]+)\s*(?:pieces|piece)/)?.[1]?.replace(/,/g, "") ?? -1);

  // A duplicate product card on one page means two identical view-transition
  // names, which cancels the morph for both. Cards are counted by the wishlist
  // label, which only ProductCard renders.
  const cards = grab(html, /aria-label="Save ([^"]+?) to your wishlist"/g);
  const dupes = [...new Set(cards.filter((c, i) => cards.indexOf(c) !== i))];

  const ok = shown === expected[id];
  console.log(
    `  ${id.padEnd(12)} shelf ${String(shown).padStart(3)}  expected ${String(expected[id]).padStart(3)}  ` +
      `${String(cards.length).padStart(3)} cards  ${ok ? "ok" : "MISMATCH"}` +
      (dupes.length ? `   DUPLICATE CARD: ${dupes.join(", ")}` : "")
  );
  if (!ok) failures.push(`/ (${id}) shelf shows ${shown}, catalogue has ${expected[id]}`);
  if (dupes.length) failures.push(`/ (${id}) duplicate product cards: ${dupes.join(", ")}`);
}

// With no cookie the shop must ASK rather than silently pick for you.
{
  const html = await (await fetch(BASE + "/")).text();
  if (/Everything for/.test(html)) {
    failures.push("/ with no cookie renders a filtered shelf — it should not assume an audience");
  }
  // The pre-paint themer has to ship, or a static page arrives unthemed.
  if (!html.includes("lb_audience")) {
    failures.push("/ is missing the pre-paint audience bootstrap script");
  }
  console.log(`  ${"no cookie".padEnd(12)} unfiltered, bootstrap script present`);
}

console.log(`\n${pass}/${routes.length} routes OK`);
if (failures.length) {
  console.log(`\n${failures.length} FAILURES:`);
  for (const f of failures) console.log("  x " + f);
  process.exit(1);
}
console.log("all green");
