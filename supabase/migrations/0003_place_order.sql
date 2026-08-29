-- ---------------------------------------------------------------------------
-- 0003_place_order.sql — transactional order placement.
--
-- Before this, checkout re-priced every line, inserted the order, and THEN
-- decremented stock in a best-effort loop. Two customers taking the last unit
-- at the same moment both got a confirmation. This function closes that
-- window: one transaction takes the row locks, checks the stock, writes the
-- order and decrements — or none of it happens.
--
-- Reads the schema from 0001 as it stands: text ids, shipping details stored
-- on the order rather than joined, and `orders.total` held to
-- `greatest(0, subtotal + delivery_fee - discount)` by a CHECK. That CHECK is
-- why the lines are priced in full before the order row is written rather than
-- inserted at zero and corrected — there is no moment where the row does not
-- add up. The same ordering keeps `sync_customer_totals` from counting a
-- customer's spend twice.
--
-- ORDER NUMBERS. Nothing here generates one: `orders.order_number` defaults to
-- public.next_order_number(), which is nextval() over a sequence, and the
-- insert reads it back. That is deliberate and it is the only safe option.
-- max(order_number) + 1 — what Phase 1 did in JS — and count(*) + 1 both read a
-- value another transaction is about to change, so two simultaneous checkouts
-- compute the same number and one insert loses to the unique index. A
-- client-side timestamp collides the moment two customers press Place order in
-- the same millisecond, and it trusts a clock we do not control. nextval() is
-- atomic and explicitly NON-transactional: a rollback burns the number instead
-- of handing it back, so no two callers can ever be given the same one. That
-- trades gaps for uniqueness, which is the right way round — an order number
-- is a label the owner reads down a phone line, not a count of sales.
--
-- The payload, as sent by SupabaseOrderRepository.create():
--   p_order { created_at, customer { full_name, phone, email, address, area,
--             city, province, postal_code }, subtotal, delivery_fee, discount,
--             discount_code, payment_method, payment_status, status,
--             customer_notes, is_demo }
--   p_items [ { product_id, sku, quantity, unit_price, product_name,
--               variant_label, image_src } ]
--
-- Who computes what: this function computes ALL of it. The caller
-- (src/app/(storefront)/checkout/actions.ts) prices the bag so the shopper is
-- shown a total before they commit, and sends its figures along — but every
-- one of them is re-derived here under lock and the order is refused if the
-- two disagree. Unit prices come from the locked variant rows; the delivery
-- fee from the `commerce` settings row seeded at the foot of this file; the
-- discount from the rule the code names, not from the amount the caller
-- attached to it. Nothing on the money is taken on trust, which is the whole
-- point of the function existing.
--
-- Raised conditions carry PostgREST's PT400 SQLSTATE — its convention for
-- "the caller got it wrong", mapped to HTTP 400 — and name the refusal in the
-- hint, which PostgREST passes through untouched. A plain SQLSTATE outside
-- PostgREST's map would surface an ordinary sold-out line as a 500 and page
-- whoever watches the logs. The repository reads the hint:
--   LB001  the order has no usable lines
--   LB002  a product or variant is gone, or no longer published
--   LB003  not enough stock and backorders are off
--   LB004  a price moved between pricing and placing
--   LB005  the money on the order does not add up
--
-- NOT solved here: retry safety. A double-submitted form places two orders.
-- That needs a caller-supplied idempotency key and a unique index on `orders`,
-- which belongs in the schema migration rather than in this function.
-- ---------------------------------------------------------------------------
create or replace function public.place_order(p_order jsonb, p_items jsonb)
returns text
language plpgsql
security definer
-- Mandatory under SECURITY DEFINER: without it a caller can put their own
-- schema first and have `products` resolve to a table they control.
set search_path = public, pg_temp
as $$
declare
  v_order_id       text;
  v_order_number   text;
  v_line           jsonb;
  v_lines          jsonb := '[]'::jsonb;
  v_position       integer := 0;
  v_subtotal       integer := 0;
  v_delivery_fee   integer;
  v_discount       integer := 0;
  v_discount_code  text;
  v_free_delivery  boolean := false;
  v_settings       jsonb;
  v_threshold      integer;
  v_standard_fee   integer;
  v_rule_type      text;
  v_rule_value     integer;
  v_rule_min       integer;
  v_sent_delivery  integer;
  v_sent_discount  integer;
  v_product_id     text;
  v_variant_id     text;
  v_sku            text;
  v_label          text;
  v_quantity       integer;
  v_unit_price     integer;
  v_expected_price integer;
  v_stock          integer;
  v_claimed        jsonb := '{}'::jsonb;
  v_already        integer;
  v_backorders     boolean;
  v_status         text;
  v_product_name   text;
  v_color_name     text;
begin
  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'This order has nothing in it.'
      using errcode = 'PT400', hint = 'LB001';
  end if;

  -- What the caller thinks the delivery and the discount come to. Kept only to
  -- compare against the figures derived below; neither is ever stored.
  v_sent_delivery := (p_order ->> 'delivery_fee')::integer;
  v_sent_discount := (p_order ->> 'discount')::integer;
  v_discount_code := nullif(upper(trim(coalesce(p_order ->> 'discount_code', ''))), '');

  -- The shop's delivery rules, in one place, editable from admin Settings. The
  -- fallbacks mirror COMMERCE in src/lib/site.ts — they only apply until the
  -- row seeded at the foot of this migration exists, and matching the literals
  -- the storefront renders is the point: a shopper is quoted the fee before
  -- they commit to it.
  v_settings     := (select value from public.settings where key = 'commerce');
  v_threshold    := coalesce((v_settings ->> 'free_delivery_threshold')::integer, 4500);
  v_standard_fee := coalesce((v_settings ->> 'standard_delivery_fee')::integer, 250);

  -- Every lock this order needs, taken up front, in id order, in one
  -- statement. It locks every colourway of every product in the bag rather
  -- than only the ones being bought: a superset, but one whose ordering is
  -- trivially the same for any two callers, so two checkouts sharing a product
  -- queue instead of deadlocking. At this catalogue size the extra rows cost
  -- nothing and remove a whole class of ordering bug. LockRows sits above
  -- Sort, so the rows really are locked in sorted order.
  perform 1
     from public.product_variants v
    where v.product_id in (
            select l ->> 'product_id' from jsonb_array_elements(p_items) l
          )
    order by v.id
      for update;

  -- Pass one: resolve, verify, price. Nothing is written yet.
  for v_line in select value from jsonb_array_elements(p_items) loop
    v_product_id := v_line ->> 'product_id';
    v_sku        := coalesce(v_line ->> 'sku', '');
    v_label      := coalesce(v_line ->> 'variant_label', '');
    v_quantity   := (v_line ->> 'quantity')::integer;
    v_unit_price := (v_line ->> 'unit_price')::integer;

    if v_quantity is null or v_quantity < 1 then
      raise exception 'Every line needs a quantity of at least one.'
        using errcode = 'PT400', hint = 'LB001';
    end if;

    -- OrderItem carries no variant id, so the variant is resolved from what it
    -- does carry. SKU first — it is unique across the catalogue wherever it is
    -- set — falling back to the colour name for a variant the owner added
    -- before deciding on a code, where 0001 allows a blank SKU. `order by
    -- position limit 1` only matters in that fallback, and makes it a stable
    -- choice rather than an arbitrary one.
    select v.id,
           v.stock,
           coalesce(v.price_override, p.price),
           p.backorders_allowed,
           p.status,
           p.name,
           v.color_name
      into v_variant_id, v_stock, v_expected_price, v_backorders, v_status,
           v_product_name, v_color_name
      from public.product_variants v
      join public.products p on p.id = v.product_id
     where v.product_id = v_product_id
       and case when v_sku <> '' then v.sku = v_sku else v.color_name = v_label end
     order by v.position
     limit 1;

    if not found then
      raise exception 'One of the items is no longer available.'
        using errcode = 'PT400', hint = 'LB002',
              detail  = format('product %s, sku %L, colour %L', v_product_id, v_sku, v_label);
    end if;

    if v_status <> 'published' then
      raise exception '% is no longer on sale.', v_product_name
        using errcode = 'PT400', hint = 'LB002';
    end if;

    if v_unit_price is distinct from v_expected_price then
      raise exception 'The price of % has changed. Please check your bag.', v_product_name
        using errcode = 'PT400', hint = 'LB004',
              detail  = format('sent %s, current %s', v_unit_price, v_expected_price);
    end if;

    -- Two lines can name the same variant — the bag merges by colourway but
    -- nothing in the payload guarantees it, and checking each line against the
    -- same untouched stock figure would let 3 + 3 through on a stock of 4 and
    -- then decrement twice. Count what this order has already claimed.
    v_already := coalesce((v_claimed ->> v_variant_id)::integer, 0);

    if v_stock - v_already < v_quantity and not v_backorders then
      raise exception '% in % has just sold out.', v_product_name, v_color_name
        using errcode = 'PT400', hint = 'LB003',
              detail  = format('asked %s, %s left', v_quantity + v_already, v_stock);
    end if;

    v_claimed  := v_claimed || jsonb_build_object(v_variant_id, v_already + v_quantity);
    v_position := v_position + 1;
    v_subtotal := v_subtotal + v_unit_price * v_quantity;

    v_lines := v_lines || jsonb_build_object(
      'variant_id', v_variant_id,
      'product_id', v_product_id,
      'position',   v_position,
      'quantity',   v_quantity,
      'unit_price', v_unit_price,
      -- Name and colour are snapshotted, not joined at read time: an order has
      -- to still read correctly after the product is renamed or deleted.
      'product_name',  coalesce(nullif(v_line ->> 'product_name', ''), v_product_name),
      'variant_label', coalesce(nullif(v_label, ''), v_color_name),
      'sku',           v_sku,
      'image_src',     nullif(v_line ->> 'image_src', '')
    );
  end loop;

  -- The caller priced from the same rows we have just locked, so a mismatch
  -- means a price moved mid-checkout and every number downstream of it is stale.
  if (p_order ->> 'subtotal') is not null
     and (p_order ->> 'subtotal')::integer <> v_subtotal then
    raise exception 'The order total has changed. Please check your bag.'
      using errcode = 'PT400', hint = 'LB004',
            detail  = format('sent %s, computed %s', p_order ->> 'subtotal', v_subtotal);
  end if;

  -- The discount is derived from the RULE, not from the amount the caller
  -- attached to the code. Checking only that the code still exists proves
  -- nothing about the money: a 10%-off code could arrive carrying a discount
  -- equal to the whole subtotal and the row would still satisfy
  -- orders_total_is_derived, because that CHECK only proves the arithmetic is
  -- self-consistent. One lookup, and the rule decides.
  if v_discount_code is not null then
    select d.type, d.value, coalesce(d.min_subtotal, 0)
      into v_rule_type, v_rule_value, v_rule_min
      from public.discounts d
     where d.code = v_discount_code
       and d.active
       and (d.expires_at is null or d.expires_at > now());

    -- A checkout tab left open overnight cannot spend a code that has since
    -- been switched off or expired.
    if not found then
      raise exception 'That discount code is no longer valid.'
        using errcode = 'PT400', hint = 'LB005';
    end if;

    if v_subtotal < v_rule_min then
      raise exception 'That code needs a subtotal of at least Rs. %.', v_rule_min
        using errcode = 'PT400', hint = 'LB005',
              detail  = format('subtotal %s, minimum %s', v_subtotal, v_rule_min);
    end if;

    if v_rule_type = 'percent' then
      -- round() before the cast: numeric -> integer rounds half to EVEN, which
      -- would disagree with the Math.round() the caller quoted the shopper on.
      v_discount := round(v_subtotal * v_rule_value / 100.0)::integer;
    elsif v_rule_type = 'fixed' then
      v_discount := least(v_subtotal, v_rule_value);
    else
      v_free_delivery := true;  -- free_delivery: the discount itself is zero
    end if;
  end if;

  -- Derived, never accepted: the threshold is the shop's, not the browser's.
  v_free_delivery := v_free_delivery or v_subtotal >= v_threshold;
  v_delivery_fee  := case when v_free_delivery then 0 else v_standard_fee end;

  -- Refuse rather than silently store a different total from the one the
  -- shopper agreed to on the checkout page. Which means the settings row and
  -- COMMERCE in src/lib/site.ts have to keep saying the same thing: raise the
  -- fee in one and not the other and every checkout stops here.
  if v_sent_discount is not null and v_sent_discount <> v_discount then
    raise exception 'The discount on this order does not add up. Please check your bag.'
      using errcode = 'PT400', hint = 'LB005',
            detail  = format('sent %s, computed %s', v_sent_discount, v_discount);
  end if;

  if v_sent_delivery is not null and v_sent_delivery <> v_delivery_fee then
    raise exception 'The delivery charge on this order does not add up. Please check your bag.'
      using errcode = 'PT400', hint = 'LB005',
            detail  = format('sent %s, computed %s', v_sent_delivery, v_delivery_fee);
  end if;

  -- order_number is left to its column default; customer_id is filled in by
  -- the link_order_customer trigger.
  insert into public.orders (
    created_at,
    customer_full_name, customer_phone, customer_email,
    address, area, city, province, postal_code,
    subtotal, delivery_fee, discount, discount_code, total,
    payment_method, payment_status, status,
    customer_notes, is_demo
  ) values (
    -- From the Server Action, so the stored row and the object it returns
    -- agree to the millisecond; now() if the caller left it out.
    coalesce((p_order ->> 'created_at')::timestamptz, now()),
    p_order -> 'customer' ->> 'full_name',
    p_order -> 'customer' ->> 'phone',
    nullif(p_order -> 'customer' ->> 'email', ''),
    p_order -> 'customer' ->> 'address',
    nullif(p_order -> 'customer' ->> 'area', ''),
    p_order -> 'customer' ->> 'city',
    p_order -> 'customer' ->> 'province',
    nullif(p_order -> 'customer' ->> 'postal_code', ''),
    v_subtotal, v_delivery_fee, v_discount, v_discount_code,
    greatest(0, v_subtotal + v_delivery_fee - v_discount),
    p_order ->> 'payment_method',
    coalesce(p_order ->> 'payment_status', 'unpaid'),
    coalesce(p_order ->> 'status', 'new'),
    nullif(p_order ->> 'customer_notes', ''),
    coalesce((p_order ->> 'is_demo')::boolean, false)
  )
  returning id, order_number into v_order_id, v_order_number;

  -- Pass two: write the lines and take the stock. Every variant below is
  -- already locked and already checked.
  for v_line in select value from jsonb_array_elements(v_lines) loop
    insert into public.order_items (
      order_id, position, product_id,
      product_name, variant_label, sku,
      quantity, unit_price, line_total, image_src
    ) values (
      v_order_id,
      (v_line ->> 'position')::integer,
      v_line ->> 'product_id',
      v_line ->> 'product_name',
      v_line ->> 'variant_label',
      v_line ->> 'sku',
      (v_line ->> 'quantity')::integer,
      (v_line ->> 'unit_price')::integer,
      (v_line ->> 'unit_price')::integer * (v_line ->> 'quantity')::integer,
      v_line ->> 'image_src'
    );

    -- greatest(0, ...) can only bite when backorders are on: pass one refused
    -- every other route to a negative, and 0001's `check (stock >= 0)` would
    -- refuse it again. Stock resting at 0 rather than -3 is what the admin
    -- screens and the storefront's sold-out logic expect to read.
    update public.product_variants
       set stock = greatest(0, stock - (v_line ->> 'quantity')::integer)
     where id = v_line ->> 'variant_id';
  end loop;

  if v_discount_code is not null then
    update public.discounts
       set usage_count = usage_count + 1
     where code = v_discount_code;
  end if;

  return v_order_number;
end;
$$;

comment on function public.place_order(jsonb, jsonb) is
  'Places one order atomically: locks the variants, re-derives prices, delivery and discount, verifies stock, writes orders + order_items, decrements stock. Returns the order number.';

-- SECURITY DEFINER is what lets this write `orders` without anybody holding
-- insert rights on the table itself — including, one day, an anon caller if
-- checkout ever moves off the Server Action. Until then the grant stays as
-- narrow as it goes: only the service role may call it, and `public` keeps
-- nothing.
revoke all on function public.place_order(jsonb, jsonb) from public;
grant execute on function public.place_order(jsonb, jsonb) to service_role;

-- The delivery rules, in the one place that charges them. place_order() reads
-- this row and the admin Settings screen writes it; is_public because the fee
-- is quoted to the shopper long before checkout. Seeded here rather than in
-- 0001 because this is the migration that made the numbers load-bearing, and
-- `do nothing` so a re-run never stamps over the owner's edit. The values
-- match COMMERCE in src/lib/site.ts, which still holds the copy the storefront
-- renders — until site.ts is hydrated from this table, changing one means
-- changing both.
insert into public.settings (key, value, is_public)
values (
  'commerce',
  jsonb_build_object('free_delivery_threshold', 4500, 'standard_delivery_fee', 250),
  true
)
on conflict (key) do nothing;
