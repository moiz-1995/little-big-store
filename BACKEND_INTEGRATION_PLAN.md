# BACKEND INTEGRATION PLAN
### LITTLE / BIG — Phase 1 (mock) → Phase 2 (Supabase)

Phase 1 is a complete design and UX implementation on local mock data. No Supabase
project exists, no credentials are stored, and nothing in this repository talks to a
network database.

This document is the map from what exists now to what replaces it.

---

## 1. The seam

Every read and write in the application goes through one object:

```ts
// src/lib/repositories/index.ts
export const repo: Repositories = mockRepositories;
```

`Repositories` is a set of interfaces in `src/lib/repositories/types.ts`. Nothing above
that layer — no page, no component, no Server Action — imports mock data directly.
Every method is already `async`, even where the mock is synchronous, so swapping in a
network implementation is not a breaking change.

**Phase 2 is this edit:**

```ts
import { supabaseRepositories } from "./supabase";

export const repo: Repositories = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? supabaseRepositories
  : mockRepositories;
```

The mock stays as the offline/CI fallback.

---

## 2. What replaces what

| Phase 1 | Phase 2 | Notes |
|---|---|---|
| `MockProductRepository` (`src/lib/repositories/mock.ts`) | `SupabaseProductRepository` | reads `products`, `product_variants`, `product_images` |
| `MockCategoryRepository` | `SupabaseCategoryRepository` | `categories` |
| `MockCollectionRepository` | `SupabaseCollectionRepository` | `collections`, `product_collections` |
| `MockOrderRepository` | `SupabaseOrderRepository` | `orders`, `order_items` |
| `MockCustomerRepository` | `SupabaseCustomerRepository` | `customers`, `addresses` |
| `MockDiscountRepository` | `SupabaseDiscountRepository` | `discounts` |
| `MockAdminAuth` (`src/lib/services/admin-auth.ts`) | `SupabaseAdminAuth` | Supabase Auth + admin role claim |
| `BrowserPreviewMediaService` (`src/lib/services/media.ts`) | `CloudinaryMediaService` or `SupabaseStorageMediaService` | real uploads, durable URLs |
| `TemplateDescriptionGenerator` (`src/lib/services/description-generator.ts`) | `AiDescriptionGenerator` (Anthropic Messages API) | template version stays as the offline fallback |
| `src/data/products.ts`, `taxonomy.ts`, `orders.ts` | deleted | seed data only |
| `scripts/3d/render.mjs` + `src/lib/3d/**` + `public/products/**` | deleted | replaced by real photography |
| `scripts/generate-product-media.mjs` | deleted | legacy SVG generator; only the bundle shots and editorial scenes still come from it |

---

## 3. Proposed schema

Column names follow the `Product` / `Order` shapes in `src/lib/domain/types.ts`, so the
mapping layer stays thin.

### products
```
id                uuid pk
slug              text unique not null
name              text not null
kind              text not null      -- ProductKind
world             text not null      -- 'little' | 'big'
category_id       uuid fk -> categories
status            text not null      -- 'draft' | 'published' | 'archived'
short_description text
description       text[]             -- one entry per paragraph; the owner never writes HTML
price             integer not null   -- whole PKR
compare_at_price  integer
cost_price        integer            -- ADMIN ONLY, see RLS below
sku               text not null
specs             jsonb              -- ProductSpecs
features          jsonb              -- ProductFeature[]
care_instructions text[]
included_items    text[]
bundle_of         uuid[]             -- product ids, for kind = 'bundle'
low_stock_threshold integer not null default 5
backorders_allowed  boolean not null default false
badge             text
created_at        timestamptz not null default now()
updated_at        timestamptz not null default now()
```

### product_audiences
The audience system (`src/lib/domain/audience.ts`) drives the site-wide switcher and
every `/for/[audience]` page. It is many-to-many.
```
product_id  uuid fk -> products
audience    text            -- AudienceId
primary key (product_id, audience)
```

### product_variants
```
id             uuid pk
product_id     uuid fk -> products on delete cascade
color_name     text not null
color_hex      text not null
size           text
sku            text not null
stock          integer not null default 0
price_override integer
image_id       uuid fk -> product_images
position       integer
```

### product_images
```
id          uuid pk
product_id  uuid fk -> products on delete cascade
url         text not null      -- Cloudinary / Storage public URL
alt         text not null      -- never auto-generated at read time; stored
role        text not null      -- MediaRole
width       integer
height      integer
tone        text               -- dominant colour, prevents the load flash
color_name  text               -- which colourway this shot belongs to
position    integer
```

### categories / collections / product_collections
Direct translations of `src/data/taxonomy.ts`.

### orders / order_items
Direct translations of the `Order` and `OrderItem` interfaces. `is_demo boolean` stays —
it is what lets the admin distinguish practice orders from real ones during the
transition.

### customers / addresses / discounts / settings
`settings` is a single-row (or key-value) table replacing `src/lib/site.ts`. The admin
Settings screen already renders every field it will contain.

---

## 4. Security — the part that matters

Phase 1 is explicit that its admin gate is **not** authentication. See the header
comment in `src/lib/services/admin-auth.ts`. Phase 2 must add all of the following
before any real customer data exists:

1. **Server-side route protection.** A `proxy.ts` matcher over `/admin/*` that validates
   the Supabase session and an `admin` role claim, and redirects otherwise. The current
   client gate is a UX convenience and must not be the only check.

2. **Row Level Security on every table.** Specifically:
   - `products`: anon can `select` only `status = 'published'`.
   - **`products.cost_price` must never be readable by the anon key.** Either move it to
     an `product_costs` table restricted to the admin role, or expose the storefront
     through a view that omits it. Today it is only kept out of the storefront by
     discipline; in Phase 2 that must be enforced by the database.
   - `orders` / `order_items` / `customers` / `addresses`: no anon read at all. Orders
     are created through a Server Action using the service role, never from the browser.
   - `discounts`: anon may validate a code, not list them.

3. **Service-role key server-side only.** It must never appear in a `NEXT_PUBLIC_*`
   variable or reach a client component.

4. **Order pricing stays on the server.** `src/app/(storefront)/checkout/actions.ts`
   already re-prices every line from the database and ignores any amount sent by the
   browser. Keep that property.

5. **Rate limiting** on checkout and discount-code validation.

---

## 5. Order flow in Phase 2

`placeOrder` in `src/app/(storefront)/checkout/actions.ts` keeps its signature. Its body
becomes a transaction:

1. Re-read every product and variant, re-price the order server-side (already done).
2. Insert `orders` + `order_items`.
3. Decrement `product_variants.stock` atomically, failing the whole transaction if any
   line would go negative and backorders are off.
4. Fire the confirmation — WhatsApp Business API or email.
5. Return the order number.

Stock decrementing is currently a best-effort loop after the insert; in Phase 2 it must
be inside the same transaction.

---

## 6. Payments

`PAYMENT_METHODS` in `src/lib/site.ts` already carries a `status` of `live` or
`planned`, and checkout renders planned methods as visibly unavailable rather than
pretending. Adding JazzCash, Easypaisa or cards means flipping that flag and
implementing the provider handshake in the checkout action. No UI redesign is needed.

Phase 1 takes no payment and says so on the checkout screen.

---

## 7. Images

Phase 1 imagery is **rendered 3D**, not photography.

`src/lib/3d/product-scene.js` models each product procedurally — lofted
cross-sections, PBR materials, image-based lighting from a procedural room — and
`scripts/3d/render.mjs` drives a headless Chrome to render the catalogue stills.
The same scene module powers the live drag-to-rotate viewer on product pages, so
the object a shopper spins is the object in the photograph, not a lookalike.

`src/lib/3d/catalog-3d.js` is the single source of truth for which products are
modelled and in which colourways; both the renderer and the viewer import it. A
product absent from that file simply has no 3D view and falls back to stills.

A full run is ~380 images and takes a while, so re-render only what changed:

```bash
node scripts/3d/render.mjs                                   # everything
node scripts/3d/render.mjs --only=bento-lunch-box,peg-kit-drawstring-bag
node scripts/3d/render.mjs --preview                         # one shot each
```

The manifest merge is per-product, so a scoped run leaves every other product's
entry intact.

`scripts/generate-product-media.mjs` is the superseded SVG generator. It still
produces the two bundle shots and the five editorial scenes, and it merges into
the manifest rather than replacing it — it must never wipe `public/products`,
which now holds the 3D renders.

**When real photography arrives:** delete `src/lib/3d/**` and `scripts/3d/**`,
drop the `spec3D` prop from `ProductGallery`, and point the media service at the
CDN. Nothing else changes.

### The media service

`src/lib/services/media.ts` defines `MediaService`. Phase 1 implements it with
`URL.createObjectURL`, so the admin's upload step is genuinely usable but nothing
persists — which is exactly what "no storage connected" should feel like.

Phase 2 implements `upload()` as a real signed upload and returns durable URLs. The
wizard's code does not change.

On the storefront, **`src/components/storefront/product-media.tsx` is the only file that
touches `next/image` directly.** Real photography lands by changing that one component,
plus adding the remote host to `images.remotePatterns` in `next.config.ts`.

---

## 8. Description assistance

`src/lib/services/description-generator.ts` has one hard rule: it may only restate facts
the owner has already entered, and words like *waterproof*, *BPA-free*, *food-grade*,
*insulated* or *certified* are produced only when the matching field is filled in.
`auditClaims()` enforces the same rule against owner-written copy before publishing.

An `AiDescriptionGenerator` backed by the Anthropic Messages API must keep that rule:
the model receives only the entered attributes and is instructed to restate, never to
add. The template implementation stays as the offline fallback.

---

## 9. What is deliberately NOT in Phase 1

- No Supabase project, credentials, or `.env` with real values
- No database migrations (writing them before the schema is agreed would be guesswork)
- No payment provider integration
- No real authentication
- No customer accounts or order history behind a login
- No email or WhatsApp sending
- No analytics — the dashboard's numbers are computed from demo orders and labelled as such

---

## 10. Suggested Phase 2 order of work

1. Create the project; add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
2. Write migrations for the schema above; seed from `src/data/*` once, then delete it
3. `SupabaseProductRepository` + `SupabaseCategoryRepository` + `SupabaseCollectionRepository`
   — the storefront now runs on real data with no component changes
4. RLS policies, including the `cost_price` restriction
5. `SupabaseAdminAuth` + the `proxy.ts` matcher
6. `SupabaseOrderRepository` and the transactional checkout
7. Media service + real photography
8. Payments
9. Notifications

---

## 11. Checking a change did not break the shop

```bash
npx tsc --noEmit                 # types
npx eslint src scripts           # lint (0 warnings is the bar)
npm run build                    # must compile and prerender every static route
npx next start -p 3100 &
node scripts/sweep.mjs           # every route + the audience system
```

`scripts/sweep.mjs` builds its URL list from `src/data/*` and
`src/lib/domain/audience.ts` by reading them as text, so it cannot drift from
the catalogue and needs no bundler to run. It asserts more than a 200:

- every product, category, collection, audience and admin route responds
- a product page actually renders a product image, not an empty plate
- **the audience cookie changes what the server sends** — it compares the
  `N pieces` in each homepage shelf heading against the count computed from
  `products.ts`, which is the one check that would have caught the original
  "filtering still not working" bug
- with no cookie the homepage stays unfiltered rather than assuming an audience
- no product renders twice on one page, which would break the card→PDP morph

### Two checks that looked fine and were measuring nothing

Worth recording, because both passed while asserting nothing:

- grepping the SSR HTML for `view-transition-name` — React only applies that
  during a transition, so the string is never in the served markup
- grepping it for `data-audience="<id>"` — that attribute is written by the
  pre-paint bootstrap script on the client, and the string matched unrelated
  markup elsewhere on the page

Both were replaced with signals that come from the rendered page itself.
