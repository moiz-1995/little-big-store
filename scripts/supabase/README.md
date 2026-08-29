# Seeding Supabase

`seed.mjs` moves the Phase-1 catalogue — 37 products, their variants, their
rendered stills, the taxonomy, and the demo orders — into a Supabase project.

Run it **once, after the migrations**. Running it again is safe: it updates in
place rather than producing a second catalogue.

```bash
node scripts/supabase/seed.mjs --dry-run    # read and check, connect to nothing
node scripts/supabase/seed.mjs              # rows + media upload
```

Needs Node 22.18+ (or 23.6+). It reads `src/data/*.ts` directly — Node strips
the types itself, so there is no build step and no extra dependency.

---

## Before you run it

1. Create the Supabase project.
2. Apply the migrations. The seed writes rows; it does not create tables.
3. Put the credentials in `.env.local` at the repo root (gitignored):

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<the service_role key>
```

Both are in the dashboard under **Settings → API**.

The `service_role` key bypasses every RLS policy. It belongs in `.env.local`
and in your deployment's server-side environment — never in a `NEXT_PUBLIC_*`
variable, never in a client component, never in git. The script refuses to
start if it finds a `NEXT_PUBLIC_*` variable with `SERVICE_ROLE` in the name,
and never prints the key, including inside error text.

`--dry-run` needs no credentials at all. Use it to confirm the catalogue parses
and every cross-reference resolves before you touch the database.

---

## Flags

| | |
|---|---|
| `--dry-run` | Parse, resolve, check every column against the migrations, count, write nothing. No credentials needed. |
| `--skip-media` | Rows only. `product_images.src` keeps the `/products/…` paths, which still resolve against `public/`. |
| `--force-media` | Re-upload every image instead of skipping ones already in the bucket at the same size. |

---

## Media

Images come from `src/data/generated/media-manifest.json`, which is the index of
what `scripts/3d/render.mjs` produced. Files under `public/products` that the
manifest does not list are leftovers from an earlier render and are not
uploaded; the summary counts them so they do not go unnoticed.

The bucket is `product-media` by default (override with `SUPABASE_MEDIA_BUCKET`).
It is created public on first run, capped at 8 MB per file to match
`MAX_BYTES` in `src/lib/services/media.ts`, and mirrors the local layout:

```
public/products/orbit-kids-backpack/mango-front.webp
  -> product-media/products/orbit-kids-backpack/mango-front.webp
```

A re-run lists each product folder first and skips anything already there at the
same byte size, so seeding twice does not re-send 8 MB of unchanged renders.

Cache-control is 30 days — long enough for the CDN to matter, short enough that
a re-rendered image under the same name corrects itself.

`next/image` refuses a remote host it was not told about, so `next.config.ts`
allowlists the storage host — derived from `NEXT_PUBLIC_SUPABASE_URL` at config
load, not hard-coded to a project ref, and limited to
`/storage/v1/object/public/**`. Nothing to edit there per project; if that
variable is unset the allowlist is simply empty, which is correct while the
paths are still local. `src/components/storefront/product-media.tsx` is the sole
consumer of `next/image`.

---

## Idempotency, and how ids work

**Ids go in exactly as they are written.** Every primary key in `0001_init.sql`
is `text` for this reason: `p-orbit` and `orbit-kids-backpack-mango-front` are
not decoration, they are the values `Product.bundleOf`, `ProductVariant.imageId`,
the cart key `${productId}:${variantId}` and the recently-viewed list in
`localStorage` all carry. The seed hashes nothing, generates nothing, and
translates nothing.

Idempotency therefore comes from the upsert target, not from a mapping table.
Before upserting `products`, `categories`, `collections`, `customers`, `orders`
and `discounts`, the script reads back the ids of any rows that already exist
under their natural key and reuses them, so an existing row is never handed a
new primary key with children still pointing at the old one. For rows the seed
itself wrote this is a no-op; it earns its keep on `customers`, whose rows can
be minted by the `link_order_customer` trigger for a phone the seed never
listed.

Upsert targets:

| table | conflict target |
|---|---|
| `products`, `categories`, `collections` | `slug` |
| `orders` | `order_number` |
| `discounts` | `code` |
| `customers` | `phone` — the natural key, and what the order trigger upserts on |
| `product_costs` | `product_id` |
| `product_audiences` | `(product_id, audience)` |
| `product_collections` | `(product_id, collection_id)` |
| everything else | `id`, the domain id |

If an upsert fails with `42P10`, the table is missing the unique constraint that
target needs — a seed cannot upsert on a key the database does not enforce.

Writes go in foreign-key order: taxonomy, products, images, variants (because
`product_variants.image_id` points at `product_images`), join tables, customers,
discounts, orders, order items.

---

## Columns this script writes

`supabase/migrations` is the source of truth for this list, and the script now
says so in code: before every upsert — **including under `--dry-run`** — it
parses the migrations off disk and refuses to run if it is about to write a
column they do not declare. A dry run that passes has checked the column names,
not just that the catalogue parses. That is what the earlier `orders.customer`
and `products.cost_price` mistakes needed and did not have.

| table | columns written |
|---|---|
| `categories` | `id, slug, name, world, blurb, position` |
| `collections` | `id, slug, name, headline, description, world, featured, position` |
| `products` | `id, slug, name, kind, world, category_id, status, short_description, description, price, compare_at_price, sku, specs, features, care_instructions, included_items, bundle_of, low_stock_threshold, backorders_allowed, badge, created_at, updated_at` |
| `product_costs` | `product_id, cost_price` |
| `product_images` | `id, product_id, src, alt, role, width, height, tone, color_name, position` |
| `product_variants` | `id, product_id, color_name, color_hex, size, sku, stock, price_override, image_id, position` |
| `product_audiences` | `product_id, audience` |
| `product_collections` | `product_id, collection_id` |
| `customers` | `id, full_name, phone, email, city, order_count, total_spent, last_order_at` |
| `discounts` | `id, code, type, value, min_subtotal, active, usage_count, expires_at` |
| `orders` | `id, order_number, created_at, customer_full_name, customer_phone, customer_email, address, area, city, province, postal_code, subtotal, delivery_fee, discount, discount_code, total, payment_method, payment_status, status, customer_notes, internal_notes, is_demo` |
| `order_items` | `id, order_id, product_id, product_name, variant_label, sku, quantity, unit_price, line_total, image_src, position` |

Three things the seed deliberately does **not** write, because the database
owns them:

- `products.total_stock` and `featured_rank`, maintained from the variants.
- `products.search_tsv`, maintained by a trigger that reads the category name.
- `orders.customer_id`, and the `customers` totals — `link_order_customer` and
  `sync_customer_totals` set them from the orders themselves, so the seeded
  `order_count` / `total_spent` / `last_order_at` are overwritten with the
  database's own arithmetic the moment the orders land. That is correct: those
  three are facts about orders, not fields anyone types.

`Order.customer` is a nested `ShippingAddress` in the domain and eight flat
columns on the row. That is not an oversight — an order records where it
actually went, and a customer editing their address next month must not rewrite
last month's delivery.

---

## After seeding

The seed writes cost prices into `product_costs`, a table of its own, because
the service-role key may and nothing else should. `0002_rls.sql` grants anon
nothing on it at all — "the shop cannot read our margin" is a missing grant, not
a column list someone has to remember to leave out of a `select`. Do not move
`cost_price` back onto `products` to make a mapper simpler.

The 14 demo orders arrive with `is_demo = true`. That is what lets the admin
tell practice orders from the first real one. Delete them once real orders start
arriving; do not un-flag them.

**Before that deletion is safe**, `isDemo` has to mean what it says:
`src/app/(storefront)/checkout/actions.ts` currently hard-codes `isDemo: true`
on every order it creates, a leftover from the Phase-1 mock. Until that is
false, `delete from orders where is_demo = true` deletes real orders. See the
warning in `SUPABASE_SETUP.md`.
