-- ===========================================================================
-- LITTLE / BIG — 0001_init
--
-- Schema for the storefront and the owner admin. Column names track the
-- interfaces in src/lib/domain/types.ts so the Supabase repositories stay a
-- rename (snake_case here, camelCase there) rather than a translation layer.
--
-- Two rules run through the whole file:
--   * every money column is `integer` whole PKR — never numeric, never float
--   * every id is `text`, because the domain hands ids around as strings
--     ("p-orbit", "orbit-kids-backpack-mango") and Product.bundleOf,
--     ProductVariant.imageId and every repository signature carry them
--
-- Run before 0002_rls.sql. This file creates no policies, so until 0002 has
-- run do not point a public anon key at the database.
-- ===========================================================================

begin;

create schema if not exists extensions;
-- Trigram indexes back the admin's "type a few letters" search over products,
-- orders and customers, which is substring matching, not word matching.
create extension if not exists pg_trgm with schema extensions;

-- Ids are usually supplied by the application; this default only covers rows
-- inserted by hand or by a seed script that omits one.
create or replace function public.new_id() returns text
  language sql volatile as $fn$ select pg_catalog.gen_random_uuid()::text $fn$;

create or replace function public.set_updated_at() returns trigger
  language plpgsql as $fn$
begin
  new.updated_at := now();
  return new;
end $fn$;


-- ---------------------------------------------------------------------------
-- admins
--
-- Identity for the owner and any staff member they hand the admin panel to.
-- 0002 deliberately grants no way to insert a row here from the browser: an
-- admin must not be able to mint another admin.
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text,
  created_at   timestamptz not null default now()
);


-- ---------------------------------------------------------------------------
-- categories / collections
-- ---------------------------------------------------------------------------
create table public.categories (
  id         text primary key default public.new_id(),
  slug       text not null unique,
  name       text not null,
  world      text not null check (world in ('little', 'big')),
  blurb      text,
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.collections (
  id          text primary key default public.new_id(),
  slug        text not null unique,
  name        text not null,
  headline    text not null default '',
  description text not null default '',
  -- 'both' is a real domain value: a collection can span the two worlds.
  world       text not null check (world in ('little', 'big', 'both')),
  featured    boolean not null default false,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index collections_featured_idx on public.collections (featured, position)
  where featured;


-- ---------------------------------------------------------------------------
-- products
--
-- total_stock and featured_rank are stored rather than computed per query
-- because ProductQuery.inStockOnly and the "featured" sort both need them
-- BEFORE the limit is applied. Sorting in the application after a limited
-- fetch would return the wrong rows.
-- ---------------------------------------------------------------------------
create table public.products (
  id                  text primary key default public.new_id(),
  slug                text not null unique,
  name                text not null,
  kind                text not null check (kind in (
                        'kids-backpack', 'adult-backpack', 'laptop-bag', 'travel-bag',
                        'lunch-box', 'bottle', 'wallet', 'stationery', 'handbag',
                        'accessory', 'bundle')),
  world               text not null check (world in ('little', 'big')),
  category_id         text not null references public.categories (id) on delete restrict,
  status              text not null default 'draft'
                        check (status in ('draft', 'published', 'archived')),

  short_description   text not null default '',
  -- One entry per paragraph. The owner never writes HTML, so there is no
  -- markup to sanitise on the way out.
  description         text[] not null default '{}',

  price               integer not null default 0 check (price >= 0),
  compare_at_price    integer check (compare_at_price >= 0),
  sku                 text not null default '',

  specs               jsonb not null default '{}'::jsonb
                        check (jsonb_typeof(specs) = 'object'),
  features            jsonb not null default '[]'::jsonb
                        check (jsonb_typeof(features) = 'array'),

  care_instructions   text[] not null default '{}',
  included_items      text[] not null default '{}',
  -- Product ids, for kind = 'bundle'. Deliberately not a foreign-key array:
  -- a bundle that loses a member should render short, not fail to load.
  bundle_of           text[] not null default '{}',

  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  backorders_allowed  boolean not null default false,
  badge               text check (badge in ('new', 'bestseller', 'bundle', 'last-few')),

  -- Maintained by a trigger on product_variants.
  total_stock         integer not null default 0,
  -- Mirrors sortProducts(..., 'featured') in the Phase-1 mock: bestsellers
  -- first, then anything else badged, with out-of-stock pushed below both.
  featured_rank       integer generated always as (
                        (case when badge = 'bestseller' then 0
                              when badge is not null then 1
                              else 2 end)
                        + (case when total_stock > 0 then 0 else 5 end)
                      ) stored,
  -- Maintained by a trigger; includes the category name, which the mock's
  -- search matched on and which a generated column cannot reach.
  search_tsv          tsvector,
  -- The same fields joined into one string, for the same reason but a
  -- different question. ProductQuery.search is a substring match, not a word
  -- match — "backpa" has to hit "Backpacks" and a term may straddle two
  -- fields ("orbit backpack" = name + category) — which a tsvector cannot do
  -- and a trigram index over this column can.
  search_document     text not null default '',

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on column public.products.total_stock is
  'Sum of product_variants.stock, maintained by trigger. Never written directly.';

-- The storefront never queries without a status filter, so status leads every
-- composite index.
create index products_status_created_idx  on public.products (status, created_at desc);
create index products_status_featured_idx on public.products (status, featured_rank, created_at desc);
create index products_status_price_idx    on public.products (status, price);
create index products_status_name_idx     on public.products (status, name);
create index products_status_world_idx    on public.products (status, world);
create index products_status_kind_idx     on public.products (status, kind);
create index products_category_idx        on public.products (category_id)
  where status = 'published';
create index products_in_stock_idx        on public.products (status, total_stock)
  where total_stock > 0;
create index products_sku_idx             on public.products (sku);
create index products_search_idx          on public.products using gin (search_tsv);
-- Substring search for both lists, where the shopper or the owner types half a
-- word. Over search_document rather than name, because that is what the
-- repository matches on.
create index products_search_trgm_idx     on public.products
  using gin (search_document extensions.gin_trgm_ops);


-- ---------------------------------------------------------------------------
-- product_costs
--
-- Product.costPrice lives in its own table so that "the anon key must never
-- read it" is a missing grant rather than a column list someone has to
-- remember to leave out of a select. See 0002_rls.sql.
-- ---------------------------------------------------------------------------
create table public.product_costs (
  product_id text primary key references public.products (id) on delete cascade,
  cost_price integer check (cost_price >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.product_costs is
  'Admin only. Product.costPrice. anon holds no grant on this table at all.';


-- ---------------------------------------------------------------------------
-- product_audiences — many-to-many; drives the switcher and /for/[audience]
-- ---------------------------------------------------------------------------
create table public.product_audiences (
  product_id text not null references public.products (id) on delete cascade,
  audience   text not null check (audience in (
               'toddler', 'child', 'teen', 'young-adult', 'adult', 'mum', 'dad')),
  primary key (product_id, audience)
);

-- The audience page reads the other way round: everything for 'teen'.
create index product_audiences_audience_idx
  on public.product_audiences (audience, product_id);


-- ---------------------------------------------------------------------------
-- product_images
--
-- width and height are NOT NULL: ProductImage declares them required, and the
-- gallery reserves space from them so the page does not jump on load.
-- ---------------------------------------------------------------------------
create table public.product_images (
  id         text primary key default public.new_id(),
  product_id text not null references public.products (id) on delete cascade,
  src        text not null,
  alt        text not null,
  role       text not null check (role in (
               'front', 'angled', 'back', 'interior', 'detail', 'lifestyle', 'scale')),
  width      integer not null check (width > 0),
  height     integer not null check (height > 0),
  tone       text,
  color_name text,
  position   integer not null default 0,
  created_at timestamptz not null default now()
);

create index product_images_product_idx on public.product_images (product_id, position);


-- ---------------------------------------------------------------------------
-- product_variants
--
-- image_id is deferrable: repo.products.save() writes a whole product in one
-- transaction, and the variants can land before the images they point at.
-- ---------------------------------------------------------------------------
create table public.product_variants (
  id             text primary key default public.new_id(),
  product_id     text not null references public.products (id) on delete cascade,
  color_name     text not null,
  color_hex      text not null default '#000000',
  size           text,
  sku            text not null default '',
  stock          integer not null default 0 check (stock >= 0),
  price_override integer check (price_override >= 0),
  image_id       text references public.product_images (id) on delete set null
                   deferrable initially deferred,
  position       integer not null default 0,
  created_at     timestamptz not null default now()
);

create index product_variants_product_idx on public.product_variants (product_id, position);
-- Stock is counted against the variant SKU, so a duplicate is an inventory
-- bug. Blank is allowed and excluded: the wizard lets the owner add a colour
-- before they have decided on a code.
create unique index product_variants_sku_key on public.product_variants (sku)
  where sku <> '';

-- SECURITY DEFINER on the maintenance triggers: derived data must stay correct
-- regardless of which policy let the caller touch the row underneath it.
create or replace function public.sync_product_stock() returns trigger
  language plpgsql security definer set search_path = '' as $fn$
declare
  ids text[];
begin
  -- NEW is unassigned in a DELETE trigger, so it cannot be named on that path.
  -- Both ids are recomputed on an update: a variant can move between products.
  if tg_op = 'DELETE' then
    ids := array[old.product_id];
  elsif tg_op = 'INSERT' then
    ids := array[new.product_id];
  else
    ids := array[new.product_id, old.product_id];
  end if;

  update public.products p
     set total_stock = coalesce(
           (select sum(v.stock) from public.product_variants v where v.product_id = p.id), 0)
   where p.id = any (ids);
  return null;
end $fn$;

create trigger product_variants_sync_stock
  after insert or delete or update of stock, product_id on public.product_variants
  for each row execute function public.sync_product_stock();


-- ---------------------------------------------------------------------------
-- product_collections
-- ---------------------------------------------------------------------------
create table public.product_collections (
  product_id    text not null references public.products (id) on delete cascade,
  collection_id text not null references public.collections (id) on delete cascade,
  position      integer not null default 0,
  primary key (product_id, collection_id)
);

create index product_collections_collection_idx
  on public.product_collections (collection_id, position);


-- ---------------------------------------------------------------------------
-- Product search document
--
-- A trigger rather than a generated column, because the mock's search also
-- matched the product's category name and a generated column cannot read
-- another table.
--
-- Two documents, maintained together. The tsvector answers word queries; the
-- text one answers the substring query ProductQuery.search actually is. Its
-- field order and its single space are the mock's, verbatim:
--   [name, shortDescription, sku, category.name].join(" ")
-- so a term that straddles two fields matches here exactly where it matched
-- in Phase 1.
-- ---------------------------------------------------------------------------
create or replace function public.product_search_text(
  p_name text,
  p_short text,
  p_sku text,
  p_category_name text
) returns text language sql immutable as $fn$
  select concat_ws(' ',
    coalesce(p_name, ''), coalesce(p_short, ''),
    coalesce(p_sku, ''),  coalesce(p_category_name, ''));
$fn$;

create or replace function public.product_search_document(
  p_name text,
  p_short text,
  p_sku text,
  p_description text[],
  p_category_name text
) returns tsvector language sql immutable as $fn$
  select setweight(to_tsvector('english', coalesce(p_name, '')), 'A')
      || setweight(to_tsvector('simple',  coalesce(p_sku, '')), 'A')
      || setweight(to_tsvector('english', coalesce(p_short, '')), 'B')
      || setweight(to_tsvector('english', coalesce(p_category_name, '')), 'B')
      || setweight(to_tsvector('english',
           array_to_string(coalesce(p_description, '{}'::text[]), ' ')), 'C');
$fn$;

create or replace function public.products_refresh_search() returns trigger
  language plpgsql security definer set search_path = '' as $fn$
declare
  cat_name text;
begin
  select name into cat_name from public.categories where id = new.category_id;
  new.search_tsv := public.product_search_document(
    new.name, new.short_description, new.sku, new.description, cat_name);
  new.search_document := public.product_search_text(
    new.name, new.short_description, new.sku, cat_name);
  return new;
end $fn$;

create trigger products_refresh_search
  before insert or update of name, short_description, sku, description, category_id
  on public.products
  for each row execute function public.products_refresh_search();

-- A renamed category changes what its products match on.
create or replace function public.categories_refresh_search() returns trigger
  language plpgsql security definer set search_path = '' as $fn$
begin
  update public.products p
     set search_tsv = public.product_search_document(
           p.name, p.short_description, p.sku, p.description, new.name),
         search_document = public.product_search_text(
           p.name, p.short_description, p.sku, new.name)
   where p.category_id = new.id;
  return null;
end $fn$;

create trigger categories_refresh_search
  after update of name on public.categories
  for each row when (old.name is distinct from new.name)
  execute function public.categories_refresh_search();


-- ---------------------------------------------------------------------------
-- customers / addresses
--
-- Customer is a derived record in the domain: orderCount, totalSpent and
-- lastOrderAt are facts about orders, not fields anyone types. They are kept
-- as columns, maintained by trigger, so /admin/customers is one cheap read.
-- ---------------------------------------------------------------------------
create table public.customers (
  id            text primary key default public.new_id(),
  -- Phone is the identity: a cash-on-delivery shop confirms over WhatsApp and
  -- most customers never give an email.
  phone         text not null unique,
  full_name     text not null default '',
  email         text,
  city          text not null default '',
  order_count   integer not null default 0,
  total_spent   integer not null default 0,
  last_order_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index customers_last_order_idx on public.customers (last_order_at desc nulls last);
create index customers_name_trgm_idx  on public.customers
  using gin (full_name extensions.gin_trgm_ops);

-- Saved addresses for a returning customer. Nothing reads this yet — checkout
-- writes its address onto the order itself — it exists so that a later
-- "use my last address" has somewhere to live.
create table public.addresses (
  id          text primary key default public.new_id(),
  customer_id text not null references public.customers (id) on delete cascade,
  label       text,
  full_name   text not null,
  phone       text not null,
  address     text not null,
  area        text,
  city        text not null,
  province    text not null,
  postal_code text,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

create index addresses_customer_idx on public.addresses (customer_id);


-- ---------------------------------------------------------------------------
-- orders
--
-- The shipping details are stored ON the order, not as a foreign key into
-- addresses. Order.customer is a ShippingAddress value, not a reference: an
-- order records where it actually went, and a customer editing their address
-- next month must not rewrite last month's delivery.
-- ---------------------------------------------------------------------------
create sequence if not exists public.order_number_seq start with 1042;

create or replace function public.next_order_number() returns text
  language sql volatile as $fn$
  select 'LB-' || nextval('public.order_number_seq')::text
$fn$;

create table public.orders (
  id                 text primary key default public.new_id(),
  order_number       text not null unique default public.next_order_number(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  customer_id        text references public.customers (id) on delete set null,
  customer_full_name text not null,
  customer_phone     text not null,
  customer_email     text,
  address            text not null,
  area               text,
  city               text not null,
  province           text not null,
  postal_code        text,

  subtotal           integer not null check (subtotal >= 0),
  delivery_fee       integer not null default 0 check (delivery_fee >= 0),
  discount           integer not null default 0 check (discount >= 0),
  discount_code      text,
  total              integer not null check (total >= 0),

  payment_method     text not null,
  payment_status     text not null default 'unpaid'
                       check (payment_status in ('unpaid', 'paid', 'refunded', 'cod_pending')),
  status             text not null default 'new' check (status in (
                       'new', 'contacted', 'confirmed', 'packing', 'ready_to_ship',
                       'shipped', 'delivered', 'cancelled', 'return_requested', 'returned')),

  customer_notes     text,
  internal_notes     text,
  is_demo            boolean not null default false,

  -- The arithmetic the browser is not trusted with, made structural: a row
  -- whose total does not follow from its own parts cannot be stored.
  constraint orders_total_is_derived
    check (total = greatest(0, subtotal + delivery_fee - discount))
);

-- PAYMENT_METHODS in src/lib/site.ts gains JazzCash and cards by flipping a
-- flag; a CHECK here would turn that into a migration.
comment on column public.orders.payment_method is
  'A PAYMENT_METHODS id from src/lib/site.ts. Unconstrained on purpose.';

create index orders_created_idx        on public.orders (created_at desc);
create index orders_status_created_idx on public.orders (status, created_at desc);
create index orders_payment_idx        on public.orders (payment_method, created_at desc);
create index orders_customer_idx       on public.orders (customer_id);
create index orders_phone_idx          on public.orders (customer_phone);
-- One index for the admin's single search box, which matches an order number,
-- a name, a phone or a city.
create index orders_search_trgm_idx    on public.orders using gin (
  (order_number || ' ' || customer_full_name || ' ' || customer_phone || ' ' || city)
  extensions.gin_trgm_ops);

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id            text primary key default public.new_id(),
  order_id      text not null references public.orders (id) on delete cascade,
  position      integer not null default 0,
  -- No foreign key. An order item is a historical record and already carries
  -- its own name, sku, label and price; pointing it at a live product row
  -- would let a catalogue change rewrite a sale.
  product_id    text not null,
  product_name  text not null,
  variant_label text not null default '',
  sku           text not null default '',
  quantity      integer not null check (quantity > 0),
  unit_price    integer not null check (unit_price >= 0),
  line_total    integer not null check (line_total >= 0),
  image_src     text,

  constraint order_items_line_total_is_derived
    check (line_total = unit_price * quantity)
);

create index order_items_order_idx   on public.order_items (order_id, position);
create index order_items_product_idx on public.order_items (product_id);

-- Keep the customer record in step with the orders table, so /admin/customers
-- is a plain select rather than a report.
create or replace function public.link_order_customer() returns trigger
  language plpgsql security definer set search_path = '' as $fn$
declare
  v_id text;
begin
  insert into public.customers (phone, full_name, email, city)
  values (new.customer_phone, new.customer_full_name, new.customer_email, new.city)
  on conflict (phone) do update
     set full_name  = excluded.full_name,
         email      = coalesce(excluded.email, customers.email),
         city       = excluded.city,
         updated_at = now()
  returning id into v_id;

  new.customer_id := v_id;
  return new;
end $fn$;

create trigger orders_link_customer
  before insert or update of customer_phone, customer_full_name, customer_email, city
  on public.orders
  for each row execute function public.link_order_customer();

create or replace function public.sync_customer_totals() returns trigger
  language plpgsql security definer set search_path = '' as $fn$
declare
  phones text[];
begin
  -- Branched, not a CASE: NEW is unassigned in a DELETE trigger and naming it
  -- there fails whether or not the branch is taken.
  if tg_op = 'DELETE' then
    phones := array[old.customer_phone];
  elsif tg_op = 'INSERT' then
    phones := array[new.customer_phone];
  else
    phones := array[new.customer_phone, old.customer_phone];
  end if;

  update public.customers c
     set order_count   = agg.n,
         total_spent   = agg.spent,
         last_order_at = agg.last_at,
         updated_at    = now()
    from (
      select o.customer_phone                   as phone,
             count(*)::integer                  as n,
             coalesce(sum(o.total), 0)::integer as spent,
             max(o.created_at)                  as last_at
        from public.orders o
       -- A cancelled or returned order is not money the customer spent.
       where o.status not in ('cancelled', 'returned')
         and o.customer_phone = any (phones)
       group by o.customer_phone
    ) agg
   where c.phone = agg.phone;

  -- Every order for this phone is now cancelled or gone: zero the totals
  -- rather than leaving the last known figures standing.
  update public.customers c
     set order_count = 0, total_spent = 0, last_order_at = null, updated_at = now()
   where c.phone = any (phones)
     and not exists (
       select 1 from public.orders o
        where o.customer_phone = c.phone
          and o.status not in ('cancelled', 'returned'));

  return null;
end $fn$;

create trigger orders_sync_customer_totals
  after insert or delete or update of total, status, customer_phone on public.orders
  for each row execute function public.sync_customer_totals();


-- ---------------------------------------------------------------------------
-- discounts
--
-- Codes are stored uppercase because every lookup upper-cases the input.
-- ---------------------------------------------------------------------------
create table public.discounts (
  id           text primary key default public.new_id(),
  code         text not null unique
                 check (code = upper(code) and length(code) between 3 and 32),
  type         text not null check (type in ('percent', 'fixed', 'free_delivery')),
  value        integer not null default 0 check (value >= 0),
  min_subtotal integer check (min_subtotal >= 0),
  active       boolean not null default true,
  usage_count  integer not null default 0 check (usage_count >= 0),
  expires_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- "40% off" typed where "40 rupees off" was meant is the expensive mistake.
  constraint discounts_percent_in_range
    check (type <> 'percent' or value between 1 and 100)
);

create index discounts_active_idx on public.discounts (active) where active;

create trigger discounts_set_updated_at
  before update on public.discounts
  for each row execute function public.set_updated_at();


-- ---------------------------------------------------------------------------
-- settings
--
-- Key/value rather than one wide row: SITE, COMMERCE and CONTACT in
-- src/lib/site.ts are separate objects, and some of what lands here later — a
-- payment key, a WhatsApp token — must not be readable by a shopper.
-- is_public is what decides that; see 0002.
-- ---------------------------------------------------------------------------
create table public.settings (
  key        text primary key,
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now()
);

comment on column public.settings.is_public is
  'true = readable with the anon key. Anything holding a credential stays false.';

create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();


-- updated_at on the remaining owner-edited tables.
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();
create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();
create trigger collections_set_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();
create trigger product_costs_set_updated_at
  before update on public.product_costs
  for each row execute function public.set_updated_at();
create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

commit;
