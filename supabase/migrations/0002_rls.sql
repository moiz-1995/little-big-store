-- ===========================================================================
-- LITTLE / BIG — 0002_rls
--
-- Row Level Security on every table, plus the grants underneath it. Both
-- matter: RLS filters rows within a privilege the role already holds, so a
-- table anon has no SELECT grant on is unreadable even if a policy is later
-- written badly. Where the data must never reach the anon key — cost prices,
-- orders, customers, discounts — this file removes the grant as well as
-- writing the policy.
--
-- Roles:
--   anon          the public key shipped to every browser
--   authenticated a signed-in Supabase Auth user; admin only if is_admin()
--   service_role  server-side only, bypasses RLS entirely. Never NEXT_PUBLIC_.
--
-- Run after 0001_init.sql.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- Who is an admin
--
-- Two sources, either of which is sufficient: a role claim in the JWT, or a
-- row in public.admins. The claim is read from app_metadata and NOT from
-- user_metadata — user_metadata is writable by the user themselves through
-- the auth API, so trusting it would let any signed-up shopper promote
-- themselves to admin.
--
-- SECURITY DEFINER so the function can read public.admins without the caller
-- needing a grant on it, which also keeps the admins policy from recursing.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = ''
as $fn$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
      or exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$fn$;

-- Used by every child-table policy. SECURITY DEFINER so the parent lookup is
-- one cheap index probe instead of re-running the products policy per row.
create or replace function public.is_published_product(p_id text) returns boolean
  language sql stable security definer set search_path = ''
as $fn$
  select exists (
    select 1 from public.products p where p.id = p_id and p.status = 'published');
$fn$;

-- Both are granted below, after the blanket revoke — granting here would only
-- be taken away again three sections down.


-- ---------------------------------------------------------------------------
-- RLS on. Every table, no exceptions.
-- ---------------------------------------------------------------------------
alter table public.admins              enable row level security;
alter table public.categories          enable row level security;
alter table public.collections         enable row level security;
alter table public.products            enable row level security;
alter table public.product_costs       enable row level security;
alter table public.product_audiences   enable row level security;
alter table public.product_images      enable row level security;
alter table public.product_variants    enable row level security;
alter table public.product_collections enable row level security;
alter table public.customers           enable row level security;
alter table public.addresses           enable row level security;
alter table public.orders              enable row level security;
alter table public.order_items         enable row level security;
alter table public.discounts           enable row level security;
alter table public.settings            enable row level security;


-- ---------------------------------------------------------------------------
-- Grants: start from nothing.
--
-- Supabase's default privileges hand anon and authenticated full access to
-- every new table in `public`. That default plus a forgotten policy is how a
-- catalogue turns into a customer-list leak, so it is withdrawn here and
-- every privilege below is granted deliberately.
--
-- FUNCTIONS TOO. PostgreSQL grants EXECUTE on every new function to PUBLIC,
-- and PostgREST publishes anything anon can execute as an RPC. Left alone,
-- POST /rest/v1/rpc/next_order_number lets a visitor spin the shop's order
-- numbering into the millions before the owner's next real sale. Tables and
-- sequences start from nothing here; so do functions.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

-- The server-side repositories run as service_role and are governed by the
-- code that holds the key, not by RLS.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;
alter default privileges in schema public grant all on functions to service_role;

-- Now the deliberate exceptions, and only these.
--
-- Both predicates are evaluated inside RLS policies as the querying role, so
-- the role has to be able to execute them.
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_published_product(text) to anon, authenticated, service_role;

-- Column DEFAULTs are evaluated as the inserting role, not as the table owner:
-- an admin inserting a category without an id calls new_id(), and an admin
-- inserting an order calls next_order_number(). anon inserts nothing anywhere,
-- so anon needs neither — which is what closes the sequence-spinning RPC.
grant execute on function public.new_id() to authenticated;
grant execute on function public.next_order_number() to authenticated;

-- product_search_document(), product_search_text() and every trigger function
-- in 0001 are left with nothing, deliberately. EXECUTE on a trigger function
-- is checked when the trigger is created, not when it fires, and the two
-- search helpers are only ever called from inside SECURITY DEFINER triggers —
-- so nothing above needs a grant on any of them, and PostgREST no longer
-- publishes them.


-- ---------------------------------------------------------------------------
-- admins
--
-- Readable so the admin shell can show who is signed in. There is no insert,
-- update or delete policy on purpose: an admin cannot create another admin
-- from the browser. Staff are added from the SQL editor or a service-role
-- Server Action, which is a decision the owner makes once, deliberately.
-- ---------------------------------------------------------------------------
grant select on public.admins to authenticated;

create policy "admins: read own row or any row if admin"
  on public.admins for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));


-- ---------------------------------------------------------------------------
-- categories / collections
--
-- Public taxonomy: every shopper needs it to browse, and there is nothing in
-- it that is not already printed on the site.
-- ---------------------------------------------------------------------------
grant select on public.categories, public.collections to anon, authenticated;
grant insert, update, delete on public.categories, public.collections to authenticated;

create policy "categories: public read"
  on public.categories for select to anon, authenticated using (true);
create policy "categories: admin writes"
  on public.categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "collections: public read"
  on public.collections for select to anon, authenticated using (true);
create policy "collections: admin writes"
  on public.collections for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));


-- ---------------------------------------------------------------------------
-- products
--
-- A draft is the owner thinking out loud and an archived product has been
-- taken out of the shop; neither is public. Note there is no DELETE grant:
-- the admin archives instead of deleting, because past orders name the
-- products they contain. Deleting one is a service-role decision.
-- ---------------------------------------------------------------------------
grant select on public.products to anon, authenticated;
grant insert, update on public.products to authenticated;

create policy "products: anon reads published only"
  on public.products for select to anon
  using (status = 'published');

create policy "products: signed-in reads published"
  on public.products for select to authenticated
  using (status = 'published');

create policy "products: admin reads every status"
  on public.products for select to authenticated
  using ((select public.is_admin()));

create policy "products: admin inserts"
  on public.products for insert to authenticated
  with check ((select public.is_admin()));

create policy "products: admin updates"
  on public.products for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));


-- ---------------------------------------------------------------------------
-- product_costs — what the shop paid
--
-- anon is given no privilege at all on this table, which is the whole reason
-- cost_price was moved out of `products`. A policy alone would not be enough:
-- with a SELECT grant on the column, one mistaken `select *` in a storefront
-- query is all it takes, and PostgREST's error for a revoked column is
-- confusing enough that someone would "fix" it by re-granting. A table anon
-- cannot touch has no such failure mode.
-- ---------------------------------------------------------------------------
revoke all on public.product_costs from anon;
grant select, insert, update, delete on public.product_costs to authenticated;

create policy "product_costs: admin only"
  on public.product_costs for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- A product plus its margin in one row, for the SQL editor and for anything
-- that later reports on stock value. The repository does not read it — it asks
-- for the `product_costs(cost_price)` embed instead, because PostgREST infers
-- a view's relationships to other tables and infers a table's foreign keys,
-- and only one of those two is a guarantee.
--
-- security_invoker means the caller's own policies still apply, so the view is
-- a convenience and not a hole: a non-admin selecting from it gets published
-- products and a null cost_price, and anon has no grant on it at all.
create or replace view public.admin_products
  with (security_invoker = true) as
  select p.*, c.cost_price
    from public.products p
    left join public.product_costs c on c.product_id = p.id;

revoke all on public.admin_products from anon;
grant select on public.admin_products to authenticated;
grant select on public.admin_products to service_role;


-- ---------------------------------------------------------------------------
-- Product children: audiences, images, variants, collection membership
--
-- Visible exactly when their product is. Without this, the price and stock of
-- an unreleased product would be readable by anyone who guessed its id.
-- ---------------------------------------------------------------------------
grant select on public.product_audiences, public.product_images,
                public.product_variants, public.product_collections
  to anon, authenticated;
grant insert, update, delete on public.product_audiences, public.product_images,
                                public.product_variants, public.product_collections
  to authenticated;

create policy "product_audiences: visible with a published product"
  on public.product_audiences for select to anon, authenticated
  using (public.is_published_product(product_id));
create policy "product_audiences: admin writes"
  on public.product_audiences for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "product_images: visible with a published product"
  on public.product_images for select to anon, authenticated
  using (public.is_published_product(product_id));
create policy "product_images: admin writes"
  on public.product_images for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "product_variants: visible with a published product"
  on public.product_variants for select to anon, authenticated
  using (public.is_published_product(product_id));
create policy "product_variants: admin writes"
  on public.product_variants for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "product_collections: visible with a published product"
  on public.product_collections for select to anon, authenticated
  using (public.is_published_product(product_id));
create policy "product_collections: admin writes"
  on public.product_collections for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));


-- ---------------------------------------------------------------------------
-- customers / addresses
--
-- Names, phone numbers and home addresses of real people in Pakistan. anon
-- gets no grant and no policy: not a filtered read, none. There is no
-- customer login in this build, so nobody needs to read these from a browser
-- except the owner.
-- ---------------------------------------------------------------------------
revoke all on public.customers, public.addresses from anon;
grant select, update on public.customers to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;

create policy "customers: admin only"
  on public.customers for select to authenticated
  using ((select public.is_admin()));
-- order_count, total_spent and last_order_at are trigger-maintained; the
-- admin edits a name or a city, never the totals.
create policy "customers: admin corrects details"
  on public.customers for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "addresses: admin only"
  on public.addresses for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));


-- ---------------------------------------------------------------------------
-- orders / order_items
--
-- No anon read and, just as importantly, no anon INSERT. Checkout does not
-- write from the browser: placeOrder() re-prices every line on the server and
-- inserts with the service role. An anon insert policy would mean a total
-- arriving from a page anyone can edit, and the CHECK constraint in 0001 only
-- proves the arithmetic is self-consistent, not that the prices are real.
--
-- No delete: an order is the record of a sale. Cancel it, do not remove it.
-- ---------------------------------------------------------------------------
revoke all on public.orders, public.order_items from anon;
grant select, insert, update on public.orders to authenticated;
grant usage on sequence public.order_number_seq to authenticated;
grant select, insert, update on public.order_items to authenticated;

create policy "orders: admin reads"
  on public.orders for select to authenticated
  using ((select public.is_admin()));
create policy "orders: admin inserts"
  on public.orders for insert to authenticated
  with check ((select public.is_admin()));
-- Status changes and internal notes, from /admin/orders.
create policy "orders: admin updates"
  on public.orders for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "order_items: admin reads"
  on public.order_items for select to authenticated
  using ((select public.is_admin()));
create policy "order_items: admin inserts"
  on public.order_items for insert to authenticated
  with check ((select public.is_admin()));
create policy "order_items: admin updates"
  on public.order_items for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));


-- ---------------------------------------------------------------------------
-- discounts
--
-- A shopper needs to know whether the code they typed is real. They do not
-- need the list — that would hand every visitor every code the shop has,
-- including one meant for a single wholesale customer.
--
-- So: no table grant for anon at all, and one function that answers about
-- exactly one code. The match is `=` on an upper-cased string, never LIKE, so
-- there is no pattern that returns more than the one row asked for.
--
-- NOT CALLABLE FROM A BROWSER. Nothing in the application asks anon to run it:
-- DiscountRepository.getByCode goes through a Server Action holding the
-- service-role key. Granting anon EXECUTE anyway would publish
-- POST /rest/v1/rpc/validate_discount as an unauthenticated oracle over the
-- table — and the codes a shop this size writes are short and guessable
-- (WELCOME10, EID20), so unlimited guesses recover the whole list. There is no
-- rate limit anywhere in this project (see "Not done" in supabase/README.md),
-- so the grant is the only thing standing between a visitor and enumeration,
-- and it is not given.
--
-- If a client-side code check is ever wanted, restore the anon grant *with* an
-- actual throttle in front of it, and narrow the return type to what the
-- shopper needs — type, value, min_subtotal — not id and usage_count.
-- ---------------------------------------------------------------------------
revoke all on public.discounts from anon;
grant select, insert, update, delete on public.discounts to authenticated;

create policy "discounts: admin manages"
  on public.discounts for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.validate_discount(p_code text)
  returns table (
    id           text,
    code         text,
    type         text,
    value        integer,
    min_subtotal integer,
    active       boolean,
    usage_count  integer,
    expires_at   timestamptz
  )
  language sql stable security definer set search_path = ''
as $fn$
  select d.id, d.code, d.type, d.value, d.min_subtotal,
         d.active, d.usage_count, d.expires_at
    from public.discounts d
   where d.code = upper(btrim(p_code))
     and d.active
     and (d.expires_at is null or d.expires_at > now())
   limit 1;
$fn$;

revoke execute on function public.validate_discount(text) from public, anon, authenticated;
grant execute on function public.validate_discount(text) to service_role;


-- ---------------------------------------------------------------------------
-- settings
--
-- The delivery fee and the WhatsApp number are printed on the site; a payment
-- provider key would not be. is_public decides, per row, and it defaults to
-- false so a new setting is private until someone says otherwise.
-- ---------------------------------------------------------------------------
grant select on public.settings to anon, authenticated;
grant insert, update, delete on public.settings to authenticated;

create policy "settings: public rows are readable"
  on public.settings for select to anon, authenticated
  using (is_public);
create policy "settings: admin reads everything"
  on public.settings for select to authenticated
  using ((select public.is_admin()));
create policy "settings: admin writes"
  on public.settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));


-- ---------------------------------------------------------------------------
-- Storage — product media
--
-- Public bucket: product photography is served straight from the CDN to every
-- visitor, and a signed URL per image would only add latency to a shop front.
-- Writing is another matter — that is the staff member uploading a photo.
--
-- The limits mirror MediaService in src/lib/services/media.ts, so a file the
-- browser accepted is not rejected by the bucket, and one that slips past the
-- client check is still refused here.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-media', 'product-media', true, 8388608,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "product-media: public read"    on storage.objects;
drop policy if exists "product-media: admin uploads"  on storage.objects;
drop policy if exists "product-media: admin replaces" on storage.objects;
drop policy if exists "product-media: admin deletes"  on storage.objects;

create policy "product-media: public read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-media');

create policy "product-media: admin uploads"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-media' and (select public.is_admin()));

create policy "product-media: admin replaces"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-media' and (select public.is_admin()))
  with check (bucket_id = 'product-media' and (select public.is_admin()));

create policy "product-media: admin deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-media' and (select public.is_admin()));

commit;
