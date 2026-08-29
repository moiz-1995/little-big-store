# supabase/

The database behind LITTLE / BIG. Migrations, applied in order:

| File | What it does |
|---|---|
| `migrations/0001_init.sql` | Tables, constraints, indexes, derived columns and the triggers that maintain them. No policies. |
| `migrations/0002_rls.sql` | RLS on every table, the grants underneath it, `is_admin()`, the discount RPC and the storage bucket. |
| `migrations/0003_place_order.sql` | `place_order()` — the transactional checkout of plan §5. Documented in its own header. |
| `migrations/0004_save_product.sql` | `save_product()` — one product, its cost and all four child sets written in one transaction. Documented in its own header. |

**Do not stop after 0001.** Between it and 0002, every table is readable by
anyone holding the anon key. Run them back to back.

The rest of this file covers 0001 and 0002.

---

## Running them

Nothing here contains a URL, a project ref or a key. Create the project first,
then put your own values in `.env.local` (see `.env.example`):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # server only. Never NEXT_PUBLIC_.
```

### With the CLI

```bash
supabase link --project-ref <ref>
supabase db push
```

### Without it

Paste `0001_init.sql` into the SQL editor and run it, then `0002_rls.sql`.
Both are wrapped in a transaction, so a failure leaves nothing half-applied.

Run them as the `postgres` role. `0002` calls `ALTER DEFAULT PRIVILEGES`, which
only affects objects created later **by the role that ran it** — if your
migrations run as someone else, later tables will get Supabase's permissive
defaults back and you will have to revoke them by hand.

These files assume Supabase: they reference `auth.users`, `auth.uid()`,
`auth.jwt()`, `storage.buckets` and the `anon` / `authenticated` /
`service_role` roles. They will not run on a bare Postgres without those.

### After running

1. Create your admin user in Auth, then either add the row:
   ```sql
   insert into public.admins (user_id, email, display_name)
   values ('<auth uid>', 'owner@littlebig.pk', 'Store Owner');
   ```
   or set `app_metadata.role = 'admin'` on the user. Either satisfies
   `is_admin()`; the table is easier to audit, the claim is one less query.
2. Seed from `src/data/*` with the service role, then move
   `order_number_seq` past the demo orders so the next real order does not
   collide:
   ```sql
   select setval('public.order_number_seq',
                 (select max(replace(order_number, 'LB-', '')::bigint) from public.orders));
   ```
3. Delete `src/data/products.ts`, `taxonomy.ts`, `orders.ts` once the seed has
   landed — they are seed data, not a fallback.

---

## Corrections to BACKEND_INTEGRATION_PLAN.md §3

Section 3 was a sketch. Where it disagrees with `src/lib/domain/types.ts`, the
types won. What changed and why:

1. **Ids are `text`, not `uuid`.** The domain hands ids around as strings and
   several of them are meaningful: `p-orbit`, `cat-school-backpacks`,
   `orbit-kids-backpack-mango`, image ids like
   `orbit-kids-backpack-mango-front` that `ProductVariant.imageId` points at.
   `Product.bundleOf` is an array of them and every repository method takes
   them raw. A `uuid` column would need an id-translation table on the way in
   and out, which is not the thin mapping layer the plan asked for. New rows
   still get a generated id — `public.new_id()` returns a uuid as text.

2. **`cost_price` is not a column on `products`.** It lives in
   `product_costs`, one row per product. See below.

3. **`product_images.width` / `height` / `alt` are NOT NULL.** `ProductImage`
   declares all three required. The gallery reserves space from the dimensions,
   so a null there is a layout shift, and a null alt is an accessibility bug
   that would be discovered by a screen reader rather than by a type error.

4. **`product_variants.image_id` is `DEFERRABLE INITIALLY DEFERRED`.**
   `repo.products.save()` writes a whole product — images and variants — in one
   transaction, and the variants can be inserted before the images they
   reference.

5. **Orders carry the shipping address, not a foreign key to `addresses`.**
   `Order.customer` is a `ShippingAddress` *value*. An order is the record of
   where a parcel actually went; a customer correcting their address next month
   must not rewrite last month's delivery. `addresses` still exists, for the
   saved-address feature that does not exist yet. Nothing reads it today.

6. **`order_items.product_id` has no foreign key.** An order item already
   carries its own `product_name`, `sku`, `variant_label` and `unit_price` —
   it is a historical record. A foreign key would either block deleting a
   product or, worse, cascade a catalogue change into sales history.

7. **`products.total_stock` and `products.featured_rank` were added.**
   `ProductQuery.inStockOnly` and `sort: "featured"` both need stock summed
   across variants *before* `limit` is applied — sorting in the application
   after a limited fetch returns the wrong rows. `total_stock` is maintained by
   a trigger on `product_variants`; `featured_rank` is a generated column that
   reproduces `sortProducts(..., "featured")` from the Phase-1 mock exactly
   (bestseller, then any badge, then unbadged; out-of-stock pushed below all
   three).

8. **`products.search_tsv` and `products.search_document` were added,
   maintained by trigger rather than generated.** The mock's search matched
   name, short description, SKU *and the category's name*; a generated column
   cannot read another table. A trigger on `products` builds both documents,
   and a second trigger on `categories` rebuilds them for that category's
   products when the name changes. (That rebuild also bumps those products'
   `updated_at`. Renaming a category is rare enough that this is not worth a
   guard.)

   Two documents because there are two questions. `search_tsv` answers word
   queries. `ProductQuery.search`, though, is a *substring* match over
   `[name, shortDescription, sku, category.name].join(" ")` — "backpa" has to
   hit "Backpacks", and a term may straddle two fields ("orbit backpack" =
   name + category name). `search_document` is that exact string, indexed with
   trigrams, so the repository matches it with one `ilike` instead of an `OR`
   across separate columns that a straddling term would fall through.

9. **`orders.total` has a CHECK.** `total = greatest(0, subtotal +
   delivery_fee - discount)`, and `order_items.line_total = unit_price *
   quantity`. Plan §4.4 says pricing is re-computed server-side; this makes an
   inconsistent total unstorable rather than merely unlikely. It proves the
   arithmetic, not the prices — which is why anon still cannot insert an order
   at all.

10. **`settings` is key/value with an `is_public` flag**, not a single row.
    `SITE`, `COMMERCE` and `CONTACT` in `src/lib/site.ts` are separate objects
    with different audiences, and what lands here later — a payment key, a
    WhatsApp token — must not be readable by a shopper. `is_public` defaults to
    false, so a new setting is private until someone says otherwise.

11. **`collections.world` accepts `'both'`.** The domain type is
    `World | "both"`; the plan omitted it.

12. **`orders.payment_method` is unconstrained text.** Every other domain union
    (`status`, `payment_status`, `world`, `kind`, `badge`, `role`, `audience`,
    discount `type`) is a CHECK. Payment methods are not: plan §6 adds
    JazzCash and cards by flipping a `status` flag in `src/lib/site.ts`, and a
    CHECK here would turn that into a migration.

13. **`product_variants.sku` is unique where non-blank.** Stock is counted
    against it, so a duplicate is an inventory bug. Blank is allowed and
    excluded from the index, because the wizard lets the owner add a colourway
    before deciding on a code. `products.sku` is only indexed, not unique — it
    is a family code, and the domain never treats it as a key. *If the seed
    import trips this constraint, two variants of one product genuinely share a
    SKU; fix the data rather than dropping the index.*

Money is `integer` whole PKR everywhere, with `>= 0` checks. No `numeric`, no
`float`, nothing that can arrive as `4849.9999999`.

---

## Why `cost_price` is a separate table

The plan offered two options. Neither of the obvious ones is enough on its own:

- **Column privileges** (`revoke select (cost_price) on products from anon`)
  break `select *`. PostgREST's failure is a permission error on the whole
  request, not a missing field, and the natural way to "fix" that at 2am is to
  re-grant the column.
- **A view that omits it** only helps if anon cannot also read the base table.
  Since anon *must* read `products`, the view is decoration.

So `cost_price` lives in `public.product_costs`, and `anon` holds **no
privilege on that table at all**. There is no query, no join, no `select *` and
no policy mistake that reaches it with the public key, because the role cannot
open the table. Enforced by the database, as required.

`public.admin_products` is a `security_invoker` view joining the two, for the
SQL editor and for anything that later reports on stock value. `security_invoker`
means the caller's own policies still apply: a non-admin selecting from it sees
published products with a null `cost_price`, and anon has no grant on the view
either.

The admin repository does **not** read the view — it adds a
`product_costs(cost_price)` embed to the products select. PostgREST infers a
table's foreign keys reliably; its inference of a view's relationships to other
tables is a version-dependent convenience, and the same select also has to
carry four child embeds. One code path, one relationship mechanism.

---

## What each policy is protecting against

| Table | anon | authenticated | Protecting against |
|---|---|---|---|
| `products` | select where `status = 'published'` | same, plus everything if admin; insert/update if admin | A draft is the owner thinking out loud and an archived product has been taken out of the shop. Neither is public. No delete grant at all — the admin archives, because past orders name the products they contain. |
| `product_costs` | **no grant** | admin only | The shop's margins. See above. |
| `product_variants`, `product_images`, `product_audiences`, `product_collections` | select where the parent product is published | admin writes | Otherwise the price, stock and photos of an unreleased product are readable by anyone who guesses its id. The parent check runs through `is_published_product()`, a `security definer` lookup, so it is one index probe per row rather than a nested policy evaluation. |
| `categories`, `collections` | select all | admin writes | Nothing to protect — it is the navigation, already printed on the site. |
| `orders`, `order_items` | **no grant, and no insert** | admin only | Real names, phone numbers, addresses and what people bought. The missing *insert* matters as much as the missing select: checkout writes with the service role after re-pricing every line, so no total ever arrives from a page a customer can edit. No delete — cancel an order, do not remove it. |
| `customers`, `addresses` | **no grant** | admin only | Same data, aggregated — a single leak here is the whole customer list. There is no customer login in this build, so nothing needs to read it from a browser except the owner. |
| `discounts` | **no grant, no RPC** | admin manages | A shopper needs to know whether the code they typed is real. They do not need the list, which would hand every visitor every code including one issued to a single wholesale buyer. `validate_discount(code)` answers about exactly one code, matched with `=` on an upper-cased string — never `LIKE` — but it is granted to `service_role` only: checkout is a Server Action, no browser calls it, and an anon grant would publish it as an unauthenticated oracle that short codes (WELCOME10, EID20) can simply be guessed against. |
| `settings` | select where `is_public` | admin reads all, writes all | The delivery fee is public. A payment provider key is not, and would otherwise sit in the same table. |
| `admins` | **no grant** | own row, or all rows if admin | No insert, update or delete policy exists: **an admin cannot mint another admin from the browser.** Adding staff is a service-role action the owner takes deliberately. |
| `storage.objects` (`product-media`) | select | insert/update/delete if admin | Product photography is served to every visitor from the CDN — a signed URL per image only adds latency. Uploading is the staff member's job and nobody else's. |

`is_admin()` reads its role claim from **`app_metadata`, never
`user_metadata`** — a user can write their own `user_metadata` through the auth
API, so trusting it would let any shopper who signed up promote themselves. It
also accepts a row in `public.admins`; either is sufficient.

`service_role` bypasses RLS entirely. That is the point of it and the reason it
is server-only: it is not a key with more permissions, it is a key with none of
these checks.

### Functions start from nothing, the way tables do

PostgreSQL grants `EXECUTE` on every new function to `PUBLIC`, and PostgREST
publishes anything `anon` can execute as an RPC at `/rest/v1/rpc/<name>`. Left
at the default, `POST /rest/v1/rpc/next_order_number` lets any visitor spin the
shop's order numbering as far as they like, and the owner's next real sale is
`LB-4823911`. So 0002 revokes `EXECUTE` on all functions in `public` from
`PUBLIC`, `anon` and `authenticated`, sets the same as a default privilege, and
grants back only what is actually called:

| Function | Who may execute it | Why |
|---|---|---|
| `is_admin()`, `is_published_product(text)` | anon, authenticated, service_role | Evaluated inside RLS policies as the querying role. |
| `new_id()`, `next_order_number()` | authenticated, service_role | Column `DEFAULT`s are evaluated as the *inserting* role. anon inserts nothing anywhere, so anon needs neither. |
| `validate_discount(text)` | service_role | See below. |
| `place_order(jsonb, jsonb)`, `save_product(jsonb)` | service_role | `SECURITY DEFINER` write paths. A browser-reachable grant would be a way around every policy in this file. |
| the trigger functions, `product_search_document()`, `product_search_text()` | nobody | `EXECUTE` on a trigger function is checked when the trigger is *created*, not when it fires, and the search helpers are only called from inside `SECURITY DEFINER` triggers. |

### Guessing is still possible against checkout

`validate_discount` is no longer reachable with the anon key, so a code cannot
be guessed at directly any more. Checkout still can be — it is a Server Action
and it applies a code. Rate-limit it at the edge (plan §4.5). These files do
not.

---

## What the repository layer needs to know

What `src/lib/repositories/supabase-catalog.ts` and `supabase-commerce.ts` do,
and why:

- **There are two product repositories, not one**, and
  `src/lib/repositories/index.ts` has to export both. A single one cannot serve
  both audiences: the storefront must not see drafts or cost prices, and the
  admin lists drafts and prints margins.

  ```ts
  export const repo: Repositories = supabase ? supabaseRepositories : mockRepositories;
  // /admin only. Service role: drafts, archived products, cost prices.
  export const adminRepo: Repositories = supabase ? supabaseAdminRepositories : mockRepositories;
  ```

  Deciding per request from the signed-in user's admin claim was considered and
  rejected — it makes every storefront read cookie-dependent and therefore
  uncacheable, and the first admin to browse the shop would render shelves
  whose RSC payloads carry cost prices. Which repository a route gets is a
  property of the route.

- `Product.costPrice` is **not** on `products`. The admin select adds a
  `product_costs(cost_price)` embed; the public select does not mention the
  table at all, so no storefront render can carry a margin however a component
  is written. It is written by `save_product()`, as its own upsert — and a
  `costPrice` cleared in the admin deletes the row.
- `ProductRepository.save` is `rpc('save_product', { payload })`, not a
  sequence of upserts and deletes. See `0004_save_product.sql`.
- `DiscountRepository.getByCode` reads `discounts` with the service-role key.
  `validate_discount()` is the same query as a function and is granted to
  `service_role` only; either is fine from a Server Action, and neither is
  reachable from a browser. Both filter on `expires_at`, which the Phase-1 mock
  did not.
- `products.total_stock` covers `ProductQuery.inStockOnly`;
  `order by featured_rank asc, created_at desc` reproduces `sort: "featured"`
  (the repository re-ranks in memory after the fetch, on the same expression,
  because a `limit` has to be applied after the re-rank);
  `search_document ilike '%term%'` covers `ProductQuery.search` including
  category names, matching the mock's substring behaviour exactly. All are
  indexed. Never write `total_stock`, `search_tsv` or `search_document` — all
  three are trigger-maintained.
- `product_images.src` is `src`, not `url` — it shadows `ProductImage.src`,
  like every other column here shadows its domain field.
- `orders.order_number` defaults to `next_order_number()` (`LB-1042`, …).
  Insert without one and read it back rather than reimplementing the mock's
  max-plus-one, which races.
- Inserting an order also upserts `customers` and its aggregates, via trigger.
  `CustomerRepository.list()` is a plain select.
- Storage bucket is `product-media`, public read. Its size limit (8 MB) and
  MIME list mirror `MediaService` in `src/lib/services/media.ts`, so a file the
  browser accepted is not then refused by the bucket.

---

## Proving it works

In the SQL editor, inside a transaction, impersonate the roles. `set local
role` gives you their grants; `request.jwt.claims` gives you their identity.

```sql
begin;
set local role anon;

select count(*) from products;            -- published only
select * from product_costs;              -- ERROR: permission denied
select * from orders;                     -- ERROR: permission denied
select * from customers;                  -- ERROR: permission denied
select * from discounts;                  -- ERROR: permission denied
select * from validate_discount('CARRY10');  -- ERROR: permission denied
select public.next_order_number();        -- ERROR: permission denied
select * from settings;                   -- only is_public rows

rollback;
```

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims',
                  '{"sub":"<auth uid>","role":"authenticated","app_metadata":{"role":"admin"}}',
                  true);

select public.is_admin();                 -- t
select count(*) from products;            -- every status
select cost_price from admin_products limit 1;

rollback;
```

If the first block returns rows anywhere it says ERROR, stop and find out why
before pointing a public site at this database.

---

## Not done in 0001 / 0002

- **Idempotent checkout.** `0003_place_order.sql` makes order placement
  atomic but not retry-safe: a double-submitted form places two orders. Closing
  that needs a caller-supplied key and `orders.idempotency_key` with a unique
  index — a schema change, so it belongs in a later migration here rather than
  in the function.
- **Rate limiting** on checkout. `validate_discount` no longer needs it — anon
  cannot execute it — but a Server Action that applies a code still can be
  hammered.
- **Seed data.** These files create the shape, not the contents.
