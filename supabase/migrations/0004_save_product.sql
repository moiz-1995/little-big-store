-- ---------------------------------------------------------------------------
-- 0004_save_product.sql — one product, saved atomically.
--
-- Before this, repo.products.save() was five-plus PostgREST calls: upsert the
-- product, delete the variants, delete the images, delete the audiences,
-- delete the collections, then insert each set back. PostgREST gives every one
-- of those its own transaction, so anything that failed after the first delete
-- — a duplicate hitting product_variants_sku_key, a dropped connection, a bad
-- image id — left a published product with its photos and colourways gone and
-- nothing to roll back to. The owner's first save was the one that destroyed
-- the product.
--
-- This function is one transaction. Either the product, its cost, its photos,
-- its colourways, its audiences and its collection membership all move, or
-- none of them do.
--
-- Children are replaced wholesale rather than diffed. The admin editor sends
-- the complete set every time; a diff here would be a second source of truth
-- about what the owner meant.
--
-- COST PRICE. `cost_price` is not a column on `products` — it is one row in
-- public.product_costs, which anon holds no grant on (0001, 0002). It arrives
-- in the payload beside the product rather than inside it, and it is written
-- here as its own upsert. A number upserts; null deletes the row, so clearing
-- the field in the admin actually clears it.
--
-- The payload, as sent by toSavePayload() in src/lib/supabase/mappers.ts:
--   { product      { every writable column of public.products },
--     cost_price   integer | null,
--     images       [ product_images rows ],
--     variants     [ product_variants rows ],
--     audiences    [ { audience } ],
--     collections  [ { collection_id, position } ] }
--
-- Not written from the payload, on purpose:
--   * products.updated_at   — the BEFORE UPDATE trigger sets now(); this
--                             function returns what was actually stored, so
--                             the admin's "saved at" is the row's own clock.
--   * products.total_stock  — trigger-maintained from product_variants.
--   * products.search_tsv / search_document / featured_rank — derived.
--
-- Raised conditions carry a SQLSTATE, following 0003:
--   LB010  the payload has no product, or the product has no id
--
-- Ordering. Images are written before variants because a variant points at an
-- image row; 0001 makes that foreign key DEFERRABLE INITIALLY DEFERRED anyway,
-- which is the belt to this braces. Variants are deleted before images so the
-- `on delete set null` on image_id never fires on rows that are about to go.
-- ---------------------------------------------------------------------------

create or replace function public.save_product(payload jsonb)
returns timestamptz
language plpgsql
security definer
-- Mandatory under SECURITY DEFINER: without it a caller can put their own
-- schema first and have `products` resolve to a table they control.
set search_path = public, pg_temp
as $$
declare
  v_product    jsonb := payload -> 'product';
  v_id         text  := v_product ->> 'id';
  v_cost       integer;
  v_updated_at timestamptz;
begin
  if v_product is null or jsonb_typeof(v_product) <> 'object' or v_id is null then
    raise exception 'save_product was called without a product.' using errcode = 'LB010';
  end if;

  -- jsonb_populate_record does the casting — text[] out of a JSON array, jsonb
  -- straight through, integers out of numbers — so the column names live in
  -- the mapper and nowhere else. The insert list is explicit because the
  -- generated and trigger-maintained columns must not appear in it, and
  -- because a NULL from a missing key would defeat the NOT NULL defaults.
  insert into public.products as p (
    id, slug, name, kind, world, category_id, status,
    short_description, description, price, compare_at_price, sku,
    specs, features, care_instructions, included_items, bundle_of,
    low_stock_threshold, backorders_allowed, badge, created_at
  )
  select r.id, r.slug, r.name, r.kind, r.world, r.category_id, r.status,
         coalesce(r.short_description, ''),
         coalesce(r.description, '{}'::text[]),
         coalesce(r.price, 0),
         r.compare_at_price,
         coalesce(r.sku, ''),
         coalesce(r.specs, '{}'::jsonb),
         coalesce(r.features, '[]'::jsonb),
         coalesce(r.care_instructions, '{}'::text[]),
         coalesce(r.included_items, '{}'::text[]),
         coalesce(r.bundle_of, '{}'::text[]),
         coalesce(r.low_stock_threshold, 5),
         coalesce(r.backorders_allowed, false),
         r.badge,
         coalesce(r.created_at, now())
    from jsonb_populate_record(null::public.products, v_product) r
  on conflict (id) do update
     set slug                = excluded.slug,
         name                = excluded.name,
         kind                = excluded.kind,
         world               = excluded.world,
         category_id         = excluded.category_id,
         status              = excluded.status,
         short_description   = excluded.short_description,
         description         = excluded.description,
         price               = excluded.price,
         compare_at_price    = excluded.compare_at_price,
         sku                 = excluded.sku,
         specs               = excluded.specs,
         features            = excluded.features,
         care_instructions   = excluded.care_instructions,
         included_items      = excluded.included_items,
         bundle_of           = excluded.bundle_of,
         low_stock_threshold = excluded.low_stock_threshold,
         backorders_allowed  = excluded.backorders_allowed,
         badge               = excluded.badge
         -- created_at is not touched: a product is created once.
  returning p.updated_at into v_updated_at;

  -- The margin. Its own table, its own write, never a column on the row above.
  v_cost := nullif(payload ->> 'cost_price', '')::integer;
  if v_cost is null then
    delete from public.product_costs where product_id = v_id;
  else
    insert into public.product_costs (product_id, cost_price)
    values (v_id, v_cost)
    on conflict (product_id) do update
       set cost_price = excluded.cost_price,
           updated_at = now();
  end if;

  delete from public.product_variants    where product_id = v_id;
  delete from public.product_images      where product_id = v_id;
  delete from public.product_audiences   where product_id = v_id;
  delete from public.product_collections where product_id = v_id;

  -- product_id is taken from the product, never from the child rows: this
  -- function is SECURITY DEFINER, and a payload that named someone else's
  -- product in an image row would otherwise write there.
  insert into public.product_images (
    id, product_id, src, alt, role, width, height, tone, color_name, position
  )
  select r.id, v_id, r.src, r.alt, r.role, r.width, r.height,
         r.tone, r.color_name, coalesce(r.position, 0)
    from jsonb_populate_recordset(
           null::public.product_images,
           coalesce(payload -> 'images', '[]'::jsonb)) r;

  insert into public.product_variants (
    id, product_id, color_name, color_hex, size, sku, stock,
    price_override, image_id, position
  )
  select r.id, v_id, r.color_name, coalesce(r.color_hex, '#000000'), r.size,
         coalesce(r.sku, ''), coalesce(r.stock, 0), r.price_override,
         r.image_id, coalesce(r.position, 0)
    from jsonb_populate_recordset(
           null::public.product_variants,
           coalesce(payload -> 'variants', '[]'::jsonb)) r;

  insert into public.product_audiences (product_id, audience)
  select distinct v_id, r.audience
    from jsonb_populate_recordset(
           null::public.product_audiences,
           coalesce(payload -> 'audiences', '[]'::jsonb)) r
   where r.audience is not null;

  insert into public.product_collections (product_id, collection_id, position)
  select v_id, r.collection_id, coalesce(r.position, 0)
    from jsonb_populate_recordset(
           null::public.product_collections,
           coalesce(payload -> 'collections', '[]'::jsonb)) r
   where r.collection_id is not null
  on conflict (product_id, collection_id) do nothing;

  return v_updated_at;
end;
$$;

comment on function public.save_product(jsonb) is
  'Saves one product atomically: the row, its cost_price in product_costs, and its images, variants, audiences and collection membership replaced wholesale. Returns products.updated_at as stored.';

-- Same rule as place_order: only the key that already bypasses RLS may call
-- it. SECURITY DEFINER plus a browser-reachable grant would be a write path
-- around every policy in 0002 — if this is ever granted to `authenticated` so
-- an admin can save without a Server Action, it must first check
-- public.is_admin() in its own body.
revoke all on function public.save_product(jsonb) from public, anon, authenticated;
grant execute on function public.save_product(jsonb) to service_role;
