/**
 * Seeds a fresh Supabase project from the Phase-1 catalogue.
 *
 *   node scripts/supabase/seed.mjs              # everything, including media
 *   node scripts/supabase/seed.mjs --dry-run    # read and check, connect to nothing
 *   node scripts/supabase/seed.mjs --skip-media # rows only, keep /products/... paths
 *   node scripts/supabase/seed.mjs --force-media
 *
 * Run it after the migrations, once. It is idempotent, so running it again is
 * a no-op rather than a duplicate catalogue — see `resolveIds` below.
 *
 * The data files are TypeScript and use `@/` path aliases, but every alias
 * import in them is `import type`, which erases. Node strips the types itself
 * (22.18+), so the seed reads the real exported arrays — the same objects the
 * app renders — instead of a regex approximation of them. `scripts/sweep.mjs`
 * scrapes the same files with regex because it only needs slugs; a seed needs
 * every field, and a regex that has to be right about 37 nested products is a
 * regex that will silently be wrong about one of them.
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const DRY_RUN = process.argv.includes("--dry-run");
const SKIP_MEDIA = process.argv.includes("--skip-media");
const FORCE_MEDIA = process.argv.includes("--force-media");

/* ================================================================== */
/* preflight                                                           */
/* ================================================================== */

{
  const [maj, min] = process.versions.node.split(".").map(Number);
  const ok = maj > 23 || (maj === 23 && min >= 6) || (maj === 22 && min >= 18);
  if (!ok) {
    console.error(
      `This seed runs the TypeScript data files directly and needs Node 22.18+ ` +
        `or 23.6+ for that. You are on ${process.versions.node}.`
    );
    process.exit(1);
  }
}

// Shell environment wins; loadEnvFile does not overwrite what is already set.
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(path.join(ROOT, f));
  } catch {
    /* absent is normal */
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.SUPABASE_MEDIA_BUCKET ?? "product-media";

/**
 * A service-role key in a NEXT_PUBLIC_* variable is shipped to every browser
 * that loads the shop. Refuse before it can be used, not after.
 */
for (const name of Object.keys(process.env)) {
  if (name.startsWith("NEXT_PUBLIC_") && /SERVICE_ROLE/i.test(name)) {
    console.error(
      `${name} exists.\n\n` +
        `The service-role key must never sit behind a NEXT_PUBLIC_ prefix — Next.js\n` +
        `inlines those into the client bundle, so that key is now public. Rotate it in\n` +
        `the Supabase dashboard (Settings → API → service_role → Reset), then store it\n` +
        `as SUPABASE_SERVICE_ROLE_KEY.`
    );
    process.exit(1);
  }
}

if (!DRY_RUN && (!SUPABASE_URL || !SERVICE_ROLE_KEY)) {
  console.error(
    `Cannot seed: ${!SUPABASE_URL ? "NEXT_PUBLIC_SUPABASE_URL" : "SUPABASE_SERVICE_ROLE_KEY"} is not set.\n\n` +
      `Put both in .env.local at the repo root (it is gitignored):\n\n` +
      `  NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co\n` +
      `  SUPABASE_SERVICE_ROLE_KEY=<the service_role key>\n\n` +
      `Both are in the Supabase dashboard under Settings → API. The service_role key\n` +
      `bypasses every RLS policy, so it stays out of the browser and out of git.\n\n` +
      `To check the catalogue parses without connecting to anything:\n` +
      `  node scripts/supabase/seed.mjs --dry-run`
  );
  process.exit(1);
}

/** Nothing printed by this script may contain the key, including error text. */
const scrub = (v) => {
  const s = v instanceof Error ? (v.stack ?? v.message) : String(v);
  return SERVICE_ROLE_KEY ? s.split(SERVICE_ROLE_KEY).join("<service-role key redacted>") : s;
};

/* ================================================================== */
/* the catalogue                                                       */
/* ================================================================== */

/**
 * `import manifest from "./generated/media-manifest.json"` has no import
 * attribute, which bare Node rejects. Declaring the format here supplies the
 * one thing missing rather than editing a source file to suit a script.
 */
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      return { format: "json", shortCircuit: true, source: fs.readFileSync(new URL(url), "utf8") };
    }
    if (url.endsWith(".ts")) {
      return {
        format: "module-typescript",
        shortCircuit: true,
        source: fs.readFileSync(new URL(url), "utf8"),
      };
    }
    return nextLoad(url, context);
  },
});

const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

const { PRODUCTS } = await load("src/data/products.ts");
const { CATEGORIES, COLLECTIONS } = await load("src/data/taxonomy.ts");
const { DEMO_ORDERS, DEMO_CUSTOMERS, DEMO_DISCOUNTS } = await load("src/data/orders.ts");

/* ================================================================== */
/* ids                                                                 */
/* ================================================================== */

/*
 * There is no id translation here, and that is deliberate. 0001_init.sql types
 * every primary key as `text` precisely so the readable domain ids survive the
 * move: "p-orbit" and "orbit-kids-backpack-mango-front" are not decoration,
 * they are what Product.bundleOf, ProductVariant.imageId, the cart key
 * `${productId}:${variantId}` and the recently-viewed list in localStorage all
 * carry. Hashing them into uuids would load without error and throw away the
 * one property the schema was designed around.
 *
 * Idempotency comes from upserting on each table's natural key instead — see
 * `resolveIds` below.
 */

/* ================================================================== */
/* client                                                              */
/* ================================================================== */

let sb = null;
if (!DRY_RUN) {
  const { createClient } = await import("@supabase/supabase-js");
  sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function fail(what, error) {
  const hint =
    error.code === "42P10"
      ? `\n\nThe table has no unique constraint for that upsert target. The migration ` +
        `needs it — a seed cannot upsert on a key the database does not enforce.`
      : error.code === "PGRST204" || error.code === "42703"
        ? `\n\nThat column does not exist. This script's assumed column names are listed ` +
          `in scripts/supabase/README.md; reconcile them with the migration.`
        : "";
  console.error(`\n${what} failed: ${scrub(error.message ?? error)}${hint}`);
  process.exit(1);
}

const chunk = (rows, size) => {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
};

/* ================================================================== */
/* schema check                                                        */
/* ================================================================== */

/**
 * The column names below are an assumption about the migrations, and --dry-run
 * connects to nothing, so nothing can contradict it. That is how this script
 * came to write an `orders.customer` column that has never existed: the dry run
 * passed, and the real run died at the orders step with the catalogue already
 * written.
 *
 * The migrations are on disk and are the source of truth, so read them. Not a
 * full SQL parser — just enough to know which columns each table declares, and
 * it stays silent about any table it could not find rather than inventing a
 * failure at the one step the owner has no way to diagnose.
 */
function migrationColumns() {
  let sql;
  try {
    const dir = path.join(ROOT, "supabase/migrations");
    sql = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
      .join("\n")
      .replace(/--[^\n]*/g, "");
  } catch {
    return new Map();
  }

  // Depth counting, because a `check (kind in ('a', 'b'))` is full of commas
  // and parentheses that are not the ones we are looking for.
  const body = (from) => {
    let depth = 0;
    for (let i = from; i < sql.length; i++) {
      const ch = sql[i];
      if (ch === "'") i = sql.indexOf("'", i + 1);
      else if (ch === "(") depth++;
      else if (ch === ")" && --depth === 0) return sql.slice(from + 1, i);
      if (i < 0) break;
    }
    return null;
  };

  const topLevelParts = (text) => {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === "'") i = text.indexOf("'", i + 1);
      else if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 0) {
        parts.push(text.slice(start, i));
        start = i + 1;
      }
      if (i < 0) break;
    }
    parts.push(text.slice(start));
    return parts;
  };

  const tables = new Map();
  const columns = (t) => {
    if (!tables.has(t)) tables.set(t, new Set());
    return tables.get(t);
  };

  const CREATE = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?(\w+)"?\s*\(/gi;
  for (let m; (m = CREATE.exec(sql)); ) {
    const inner = body(m.index + m[0].length - 1);
    if (inner === null) continue;
    for (const part of topLevelParts(inner)) {
      const name = part.trim().split(/\s+/)[0]?.replace(/"/g, "");
      // Table constraints are declared alongside columns and are not columns.
      if (!name || /^(constraint|primary|unique|foreign|check|exclude|like)$/i.test(name)) continue;
      columns(m[1]).add(name);
    }
  }

  const ADD = /alter\s+table\s+(?:only\s+)?(?:public\.)?"?(\w+)"?\s+add\s+column\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?/gi;
  for (let m; (m = ADD.exec(sql)); ) columns(m[1]).add(m[2]);

  const RENAME =
    /alter\s+table\s+(?:only\s+)?(?:public\.)?"?(\w+)"?\s+rename\s+column\s+"?(\w+)"?\s+to\s+"?(\w+)"?/gi;
  for (let m; (m = RENAME.exec(sql)); ) {
    columns(m[1]).delete(m[2]);
    columns(m[1]).add(m[3]);
  }

  const DROP = /alter\s+table\s+(?:only\s+)?(?:public\.)?"?(\w+)"?\s+drop\s+column\s+(?:if\s+exists\s+)?"?(\w+)"?/gi;
  for (let m; (m = DROP.exec(sql)); ) columns(m[1]).delete(m[2]);

  return tables;
}

const SCHEMA = migrationColumns();

function checkColumns(table, rows) {
  const declared = SCHEMA.get(table);
  if (!declared || !rows.length) return;
  const unknown = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter(
    (k) => !declared.has(k)
  );
  if (!unknown.length) return;
  console.error(
    `\n${table}: this script writes ${unknown.length} column(s) the migrations do not ` +
      `declare — ${unknown.join(", ")}.\n\n` +
      `supabase/migrations is the source of truth. ${table} has:\n  ` +
      `${[...declared].join(", ")}`
  );
  process.exit(1);
}

async function upsertAll(table, rows, onConflict) {
  // Before the dry-run short-circuit: a wrong column name is exactly what a dry
  // run should be catching, and it costs nothing to catch it here.
  checkColumns(table, rows);
  if (DRY_RUN || !rows.length) return rows.length;
  for (const part of chunk(rows, 500)) {
    const { error } = await sb.from(table).upsert(part, { onConflict });
    if (error) fail(`${table} upsert`, error);
  }
  return rows.length;
}

/**
 * Keeps a second run an update rather than a primary-key collision: if a row
 * already exists under its natural key, reuse whatever id it has instead of
 * forcing the seed's id onto it and orphaning every child row that points at
 * the old value. For rows the seed itself wrote this is a no-op; it earns its
 * keep on rows the database minted — `customers`, whose ids come from the
 * link_order_customer trigger the first time an unseeded phone places an order.
 */
async function resolveIds(table, key, rows) {
  if (DRY_RUN || !rows.length) return;
  const { data, error } = await sb.from(table).select(`id, ${key}`);
  if (error) fail(`${table} read`, error);
  const existing = new Map(data.map((r) => [r[key], r.id]));
  for (const row of rows) row.id = existing.get(row[key]) ?? row.id;
}

/* ================================================================== */
/* media                                                               */
/* ================================================================== */

/**
 * Every image the catalogue references, as `local path -> public URL`. Until
 * the upload runs, each path maps to itself, which is what --skip-media leaves
 * in place: the rows are still valid against the files in public/.
 */
const mediaUrls = new Map(
  PRODUCTS.flatMap((p) => p.images.map((img) => [img.src, img.src]))
);
let uploaded = 0;
let alreadyThere = 0;

async function ensureBucket() {
  const { error } = await sb.storage.getBucket(BUCKET);
  if (!error) return;
  const created = await sb.storage.createBucket(BUCKET, {
    public: true,
    allowedMimeTypes: ["image/webp", "image/jpeg", "image/png", "image/avif"],
    fileSizeLimit: "8MB", // matches MAX_BYTES in src/lib/services/media.ts
  });
  if (created.error) fail(`create bucket "${BUCKET}"`, created.error);
  console.log(`  created public bucket "${BUCKET}"`);
}

async function uploadMedia() {
  await ensureBucket();

  // One listing per product folder, so a re-run skips what is already up
  // instead of re-sending 8 MB of unchanged renders.
  const remote = new Map();
  if (!FORCE_MEDIA) {
    await mapLimit(PRODUCTS, 8, async (p) => {
      const dir = `products/${p.slug}`;
      const { data } = await sb.storage.from(BUCKET).list(dir, { limit: 1000 });
      for (const f of data ?? []) remote.set(`${dir}/${f.name}`, f.metadata?.size ?? -1);
    });
  }

  const jobs = [];
  for (const p of PRODUCTS) {
    for (const img of p.images) {
      // The bucket mirrors public/ exactly, so a local file and its object
      // are always the same path with the leading slash removed.
      const key = img.src.replace(/^\//, "");
      jobs.push({ local: path.join(ROOT, "public", key), key, src: img.src });
    }
  }

  await mapLimit(jobs, 6, async (job) => {
    const stat = await fsp.stat(job.local);

    if (remote.get(job.key) === stat.size) {
      alreadyThere++;
    } else {
      const body = await fsp.readFile(job.local);
      const { error } = await sb.storage.from(BUCKET).upload(job.key, body, {
        contentType: "image/webp",
        // A month: long enough for the CDN to matter, short enough that a
        // re-rendered image under the same name corrects itself.
        cacheControl: "2592000",
        upsert: true,
      });
      if (error) fail(`upload ${job.key}`, error);
      uploaded++;
    }

    const { data } = sb.storage.from(BUCKET).getPublicUrl(job.key);
    mediaUrls.set(job.src, data.publicUrl);
  });
}

async function mapLimit(items, limit, fn) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    let next;
    while ((next = queue.shift()) !== undefined) await fn(next);
  });
  await Promise.all(workers);
}

/* ================================================================== */
/* run                                                                 */
/* ================================================================== */

const started = Date.now();
console.log(
  DRY_RUN
    ? "LITTLE / BIG — dry run. Reading the catalogue, connecting to nothing.\n"
    : `LITTLE / BIG — seeding ${new URL(SUPABASE_URL).host}\n`
);

// Checked before anything is written, so a half-rendered catalogue stops the
// run rather than producing product_images rows that point at nothing.
{
  const missing = [...mediaUrls.keys()].filter(
    (src) => !fs.existsSync(path.join(ROOT, "public", src.replace(/^\//, "")))
  );
  if (missing.length) {
    console.error(
      `${missing.length} image(s) in the media manifest are not on disk, starting with\n` +
        `  ${missing.slice(0, 3).join("\n  ")}\n\n` +
        `Run \`node scripts/3d/render.mjs\` before seeding.`
    );
    process.exit(1);
  }
}

if (!DRY_RUN && !SKIP_MEDIA) await uploadMedia();

// `position` carries the array order in taxonomy.ts, which is the merchandising
// order — LITTLE first, then BIG. Both repositories sort on it and fall back to
// name, so leaving it at the default 0 alphabetises the whole taxonomy and
// interleaves the two worlds.
const categoryRows = CATEGORIES.map((c, i) => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  world: c.world,
  blurb: c.blurb ?? null,
  position: i,
}));
await resolveIds("categories", "slug", categoryRows);
await upsertAll("categories", categoryRows, "slug");
const categoryId = new Map(CATEGORIES.map((c, i) => [c.id, categoryRows[i].id]));

const collectionRows = COLLECTIONS.map((c, i) => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  headline: c.headline,
  description: c.description,
  world: c.world,
  featured: c.featured,
  position: i,
}));
await resolveIds("collections", "slug", collectionRows);
await upsertAll("collections", collectionRows, "slug");
const collectionId = new Map(COLLECTIONS.map((c, i) => [c.id, collectionRows[i].id]));

const productRows = PRODUCTS.map((p) => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  kind: p.kind,
  world: p.world,
  category_id: categoryId.get(p.categoryId) ?? null,
  status: p.status,
  short_description: p.shortDescription,
  description: p.description,
  price: p.price,
  compare_at_price: p.compareAtPrice ?? null,
  sku: p.sku,
  specs: p.specs,
  features: p.features,
  care_instructions: p.careInstructions ?? [],
  included_items: p.includedItems ?? [],
  low_stock_threshold: p.lowStockThreshold,
  backorders_allowed: p.backordersAllowed,
  badge: p.badge ?? null,
  created_at: p.createdAt,
  updated_at: p.updatedAt,
}));
await resolveIds("products", "slug", productRows);
const productId = new Map(PRODUCTS.map((p, i) => [p.id, productRows[i].id]));

// bundle_of holds product ids, so it can only be filled once every product has
// its final id — which resolveIds may have taken from an existing row.
for (const [i, p] of PRODUCTS.entries()) {
  productRows[i].bundle_of = (p.bundleOf ?? []).map((id) => productId.get(id)).filter(Boolean);
}
await upsertAll("products", productRows, "slug");

// Product.costPrice is a row in its own table, not a column on products: 0002
// grants anon nothing on product_costs, which makes "the shop cannot read our
// margin" a missing grant rather than a column list someone has to remember.
// Products with no cost recorded get no row rather than a null one.
const costRows = PRODUCTS.filter((p) => p.costPrice != null).map((p) => ({
  product_id: productId.get(p.id),
  cost_price: p.costPrice,
}));
await upsertAll("product_costs", costRows, "product_id");

// Images before variants: product_variants.image_id points at product_images.
const imageRows = PRODUCTS.flatMap((p) =>
  p.images.map((img, i) => ({
    id: img.id,
    product_id: productId.get(p.id),
    src: mediaUrls.get(img.src) ?? img.src,
    alt: img.alt,
    role: img.role,
    width: img.width,
    height: img.height,
    tone: img.tone ?? null,
    color_name: img.colorName ?? null,
    position: i,
  }))
);
await upsertAll("product_images", imageRows, "id");

const variantRows = PRODUCTS.flatMap((p) =>
  p.variants.map((v, i) => ({
    id: v.id,
    product_id: productId.get(p.id),
    color_name: v.colorName,
    color_hex: v.colorHex,
    size: v.size ?? null,
    sku: v.sku,
    stock: v.stock,
    price_override: v.priceOverride ?? null,
    image_id: p.images.some((img) => img.id === v.imageId) ? v.imageId : null,
    position: i,
  }))
);
await upsertAll("product_variants", variantRows, "id");

const audienceRows = PRODUCTS.flatMap((p) =>
  p.audiences.map((audience) => ({ product_id: productId.get(p.id), audience }))
);
await upsertAll("product_audiences", audienceRows, "product_id,audience");

const productCollectionRows = PRODUCTS.flatMap((p) =>
  p.collectionIds
    .filter((id) => collectionId.has(id))
    .map((id) => ({ product_id: productId.get(p.id), collection_id: collectionId.get(id) }))
);
await upsertAll("product_collections", productCollectionRows, "product_id,collection_id");

// Phone is the identity, not id: link_order_customer upserts on it, so a phone
// that appears in DEMO_ORDERS but not in DEMO_CUSTOMERS already has a
// trigger-minted row here by the second run. Upserting on id instead would
// collide with that row's unique phone. order_count / total_spent / last_order_at
// are seeded for the shape of the data, then overwritten by
// sync_customer_totals once the orders below land — the database's arithmetic
// wins, which is the point of keeping them as columns.
const customerRows = DEMO_CUSTOMERS.map((c) => ({
  id: c.id,
  full_name: c.fullName,
  phone: c.phone,
  email: c.email ?? null,
  city: c.city,
  order_count: c.orderCount,
  total_spent: c.totalSpent,
  last_order_at: c.lastOrderAt,
}));
await resolveIds("customers", "phone", customerRows);
await upsertAll("customers", customerRows, "phone");

const discountRows = DEMO_DISCOUNTS.map((d) => ({
  id: d.id,
  code: d.code,
  type: d.type,
  value: d.value,
  min_subtotal: d.minSubtotal ?? null,
  active: d.active,
  usage_count: d.usageCount,
  expires_at: d.expiresAt ?? null,
}));
await resolveIds("discounts", "code", discountRows);
await upsertAll("discounts", discountRows, "code");

// Order.customer is a nested ShippingAddress in the domain; 0001 flattens it
// onto the order itself, because an order records where it actually went and a
// customer editing their address next month must not rewrite last month's
// delivery. customer_id is left to link_order_customer to fill in.
const orderRows = DEMO_ORDERS.map((o) => ({
  id: o.id,
  order_number: o.orderNumber,
  created_at: o.createdAt,
  customer_full_name: o.customer.fullName,
  customer_phone: o.customer.phone,
  customer_email: o.customer.email ?? null,
  address: o.customer.address,
  area: o.customer.area ?? null,
  city: o.customer.city,
  province: o.customer.province,
  postal_code: o.customer.postalCode ?? null,
  subtotal: o.subtotal,
  delivery_fee: o.deliveryFee,
  discount: o.discount,
  discount_code: o.discountCode ?? null,
  total: o.total,
  payment_method: o.paymentMethod,
  payment_status: o.paymentStatus,
  status: o.status,
  customer_notes: o.customerNotes ?? null,
  internal_notes: o.internalNotes ?? null,
  is_demo: o.isDemo,
}));
await resolveIds("orders", "order_number", orderRows);
await upsertAll("orders", orderRows, "order_number");
const orderId = new Map(DEMO_ORDERS.map((o, i) => [o.orderNumber, orderRows[i].id]));

const orderItemRows = DEMO_ORDERS.flatMap((o) =>
  o.items.map((it, i) => ({
    // Order items have no natural key of their own; their position in an
    // order is one, and it is stable because the seed orders are frozen.
    id: `${o.id}-item-${i}`,
    order_id: orderId.get(o.orderNumber),
    product_id: productId.get(it.productId) ?? null,
    product_name: it.productName,
    variant_label: it.variantLabel,
    sku: it.sku,
    quantity: it.quantity,
    unit_price: it.unitPrice,
    line_total: it.lineTotal,
    image_src: it.imageSrc ? (mediaUrls.get(it.imageSrc) ?? it.imageSrc) : null,
    position: i,
  }))
);
await upsertAll("order_items", orderItemRows, "id");

/* ================================================================== */
/* summary                                                             */
/* ================================================================== */

const row = (label, n, note = "") =>
  `  ${label.padEnd(16)}${String(n).padStart(4)}${note ? `   ${note}` : ""}`;

const orphans = fs
  .readdirSync(path.join(ROOT, "public/products"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) =>
    fs.readdirSync(path.join(ROOT, "public/products", d.name)).map((f) => `/products/${d.name}/${f}`)
  )
  .filter((src) => !mediaUrls.has(src)).length;

console.log(
  [
    row("products", productRows.length),
    row("variants", variantRows.length),
    row(
      "images",
      imageRows.length,
      SKIP_MEDIA || DRY_RUN
        ? "local paths kept, nothing uploaded"
        : `${uploaded} uploaded, ${alreadyThere} already in storage`
    ),
    row("cost prices", costRows.length, "product_costs, admin-only"),
    row("categories", categoryRows.length),
    row("collections", collectionRows.length),
    row("orders", orderRows.length, `${orderItemRows.length} items`),
    row("customers", customerRows.length),
    row("discounts", discountRows.length),
    "",
    row("audience links", audienceRows.length),
    row("collection links", productCollectionRows.length),
  ].join("\n")
);

if (orphans) {
  console.log(
    `\n  ${orphans} file(s) under public/products are not in the media manifest and were ` +
      `not uploaded.\n  They are leftovers from an earlier render — delete them or re-run ` +
      `scripts/3d/render.mjs.`
  );
}

console.log(
  DRY_RUN
    ? `\nDry run: the catalogue parses and every reference resolves. Nothing was written.`
    : `\nSeeded in ${((Date.now() - started) / 1000).toFixed(1)}s.`
);
