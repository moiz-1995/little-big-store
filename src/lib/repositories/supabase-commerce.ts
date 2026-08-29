import { supabaseAdmin } from "@/lib/supabase/server";
import type {
  Customer,
  Discount,
  Order,
  OrderItem,
  OrderStatus,
} from "@/lib/domain/types";
import type {
  CustomerRepository,
  DiscountRepository,
  OrderRepository,
} from "./types";

/**
 * Supabase commerce repositories — orders, customers, discounts.
 *
 * SERVER ONLY. Every method here runs on the service-role client, because none
 * of these tables is readable with the anon key (see BACKEND_INTEGRATION_PLAN.md
 * §4) and orders are written through a Server Action, never from the browser.
 * `@/lib/supabase/server` carries `import "server-only"`, so importing this
 * file from a client component fails the build rather than shipping a key, and
 * the key itself is read from process.env there — never at module scope here,
 * never under a NEXT_PUBLIC_ name.
 *
 * ---------------------------------------------------------------------------
 * WHERE THIS DIVERGES FROM THE MOCK
 * ---------------------------------------------------------------------------
 * `orders.create()` is the one method whose contract genuinely widened, and
 * checkout has been changed to match (see the try/catch in
 * src/app/(storefront)/checkout/actions.ts):
 *
 *   * the ORDER NUMBER comes back from the database, not from the caller —
 *     place_order() takes it from a sequence, which is the only way two
 *     simultaneous checkouts cannot be handed the same one;
 *   * the STOCK is decremented inside the same transaction, so the caller must
 *     not reserve it a second time;
 *   * it CAN REFUSE. A sold-out or repriced line throws OrderPlacementError
 *     rather than overselling. `create` has no error channel in the interface,
 *     so the throw is the channel, and the message is already written for the
 *     shopper.
 *
 * MockOrderRepository still stores the order exactly as handed to it and takes
 * no stock. That is the gap to close next, in the mock — not here.
 */

/** The refusals place_order() raises, named in the error's `hint`. */
const PLACEMENT_HINTS = new Set(["LB001", "LB002", "LB003", "LB004", "LB005"]);

/**
 * PostgREST maps a SQLSTATE outside its own table to HTTP 500, so a sold-out
 * line — an ordinary business outcome — would read as a server fault in the
 * logs and in anything alerting on them. place_order() raises PT400 instead,
 * PostgREST's convention for "the caller got it wrong", and names which of the
 * five refusals it was in the hint, which PostgREST passes through untouched.
 */
const PLACEMENT_SQLSTATE = "PT400";

/**
 * A refusal from place_order(), not a fault. `message` is already phrased for
 * the customer, because the database is the only layer that knows which line
 * ran out.
 */
export class OrderPlacementError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly detail?: string
  ) {
    super(message);
    this.name = "OrderPlacementError";
  }
}

/**
 * PostgREST caps an unbounded select at 1000 rows and says nothing about it.
 * The admin dashboard totals every order it is handed, so a silent truncation
 * would quietly understate revenue. Ask for the ceiling explicitly; when the
 * shop outgrows it the answer is aggregation in the database, not a bigger
 * number here.
 */
const MAX_ROWS = 1000;

/* ------------------------------------------------------------------ */
/* Row shapes                                                          */
/* ------------------------------------------------------------------ */

interface OrderItemRow {
  product_id: string;
  product_name: string;
  variant_label: string;
  sku: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  image_src: string | null;
  position: number | null;
}

interface OrderRow {
  id: string;
  order_number: string;
  created_at: string;
  customer_full_name: string;
  customer_phone: string;
  customer_email: string | null;
  address: string;
  area: string | null;
  city: string;
  province: string;
  postal_code: string | null;
  subtotal: number;
  delivery_fee: number;
  discount: number;
  discount_code: string | null;
  total: number;
  payment_method: string;
  payment_status: Order["paymentStatus"];
  status: OrderStatus;
  customer_notes: string | null;
  internal_notes: string | null;
  is_demo: boolean;
  order_items: OrderItemRow[] | null;
}

interface CustomerRow {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  city: string;
  order_count: number;
  total_spent: number;
  /** Null until the customer's first order that is neither cancelled nor returned. */
  last_order_at: string | null;
}

interface DiscountRow {
  id: string;
  code: string;
  type: Discount["type"];
  value: number;
  min_subtotal: number | null;
  active: boolean;
  usage_count: number;
  expires_at: string | null;
}

const ORDER_COLUMNS = `
  id, order_number, created_at,
  customer_full_name, customer_phone, customer_email,
  address, area, city, province, postal_code,
  subtotal, delivery_fee, discount, discount_code, total,
  payment_method, payment_status, status,
  customer_notes, internal_notes, is_demo,
  order_items (
    product_id, product_name, variant_label, sku,
    quantity, unit_price, line_total, image_src, position
  )
`;

/* ------------------------------------------------------------------ */
/* Mapping                                                             */
/* ------------------------------------------------------------------ */

const toItem = (r: OrderItemRow): OrderItem => ({
  productId: r.product_id,
  productName: r.product_name,
  variantLabel: r.variant_label,
  sku: r.sku,
  quantity: r.quantity,
  unitPrice: r.unit_price,
  lineTotal: r.line_total,
  imageSrc: r.image_src ?? undefined,
});

function toOrder(r: OrderRow): Order {
  const rows = [...(r.order_items ?? [])].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0)
  );
  return {
    id: r.id,
    orderNumber: r.order_number,
    createdAt: r.created_at,
    customer: {
      fullName: r.customer_full_name,
      phone: r.customer_phone,
      email: r.customer_email ?? undefined,
      address: r.address,
      area: r.area ?? undefined,
      city: r.city,
      province: r.province,
      postalCode: r.postal_code ?? undefined,
    },
    items: rows.map(toItem),
    subtotal: r.subtotal,
    deliveryFee: r.delivery_fee,
    discount: r.discount,
    discountCode: r.discount_code ?? undefined,
    total: r.total,
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    status: r.status,
    customerNotes: r.customer_notes ?? undefined,
    internalNotes: r.internal_notes ?? undefined,
    isDemo: r.is_demo,
  };
}

const toCustomer = (r: CustomerRow): Customer => ({
  id: r.id,
  fullName: r.full_name,
  phone: r.phone,
  email: r.email ?? undefined,
  city: r.city,
  orderCount: r.order_count,
  totalSpent: r.total_spent,
  // The admin screen sorts on this with localeCompare, so an empty string
  // sorts last and renders as nothing; null would throw.
  lastOrderAt: r.last_order_at ?? "",
});

const toDiscount = (r: DiscountRow): Discount => ({
  id: r.id,
  code: r.code,
  type: r.type,
  value: r.value,
  minSubtotal: r.min_subtotal ?? undefined,
  active: r.active,
  usageCount: r.usage_count,
  expiresAt: r.expires_at ?? undefined,
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/**
 * `,` `(` `)` and `.` are PostgREST's own delimiters inside an `or()` filter,
 * and `*` `%` `_` are `ilike` wildcards. A search box is free text, so strip
 * every one of them rather than trusting a shopper's surname not to contain a
 * comma.
 */
const searchable = (term: string) =>
  term.trim().replace(/[,().*%_\\"']/g, " ").replace(/\s+/g, " ").trim();

/** Normalised to what 0001 actually stores: upper case, no punctuation. */
const codeish = (code: string) => code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export class SupabaseOrderRepository implements OrderRepository {
  async list(filter: Parameters<OrderRepository["list"]>[0] = {}): Promise<Order[]> {
    let q = supabaseAdmin()
      .from("orders")
      .select(ORDER_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(MAX_ROWS);

    if (filter.status) q = q.eq("status", filter.status);
    if (filter.paymentMethod) q = q.eq("payment_method", filter.paymentMethod);
    if (filter.from) q = q.gte("created_at", filter.from);
    if (filter.to) q = q.lte("created_at", filter.to);

    if (filter.search) {
      const t = searchable(filter.search);
      if (t) {
        // The mock matched against the four fields concatenated, so a term
        // spanning two of them ("ayesha karachi") hit. Here each field is
        // matched on its own, which is what the admin search box is actually
        // used for — an order number, a name, or a phone number.
        q = q.or(
          [
            `order_number.ilike.*${t}*`,
            `customer_full_name.ilike.*${t}*`,
            `customer_phone.ilike.*${t}*`,
            `city.ilike.*${t}*`,
          ].join(",")
        );
      }
    }

    const { data, error } = await q;
    if (error) throw new Error(`Could not load orders: ${error.message}`);
    return (data as unknown as OrderRow[]).map(toOrder);
  }

  async getByNumber(orderNumber: string): Promise<Order | null> {
    const { data, error } = await supabaseAdmin()
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("order_number", orderNumber.trim())
      .maybeSingle();

    if (error) throw new Error(`Could not load order ${orderNumber}: ${error.message}`);
    return data ? toOrder(data as unknown as OrderRow) : null;
  }

  /**
   * The order arrives fully priced — checkout re-priced every line from the
   * database before calling us — but the money is not simply written down.
   * place_order() locks each variant, re-derives every figure on the order
   * (unit prices from the locked rows, the delivery fee from the shop's
   * settings, the discount from the rule its code names) and refuses the order
   * if any of them disagrees with what we sent, then writes the order, its
   * items and the decrements in one transaction. `order.orderNumber` and
   * `order.id` are ignored: the database assigns both, which is what makes
   * them collision-safe.
   *
   * Throws OrderPlacementError when the order is refused — a sold-out line is
   * an answer, not a fault.
   */
  async create(order: Order): Promise<Order> {
    const { data, error } = await supabaseAdmin().rpc("place_order", {
      p_order: {
        created_at: order.createdAt,
        customer: {
          full_name: order.customer.fullName,
          phone: order.customer.phone,
          email: order.customer.email ?? null,
          address: order.customer.address,
          area: order.customer.area ?? null,
          city: order.customer.city,
          province: order.customer.province,
          postal_code: order.customer.postalCode ?? null,
        },
        subtotal: order.subtotal,
        delivery_fee: order.deliveryFee,
        discount: order.discount,
        discount_code: order.discountCode ?? null,
        payment_method: order.paymentMethod,
        payment_status: order.paymentStatus,
        status: order.status,
        customer_notes: order.customerNotes ?? null,
        is_demo: order.isDemo,
      },
      // No variant id: `OrderItem` does not carry one. The SKU identifies a
      // colourway everywhere else in the shop, so place_order() resolves the
      // variant from it — falling back to the colour name, since 0001 lets a
      // half-finished variant have a blank SKU.
      p_items: order.items.map((i) => ({
        product_id: i.productId,
        product_name: i.productName,
        variant_label: i.variantLabel,
        sku: i.sku,
        quantity: i.quantity,
        unit_price: i.unitPrice,
        image_src: i.imageSrc ?? null,
      })),
    });

    if (error) {
      if (error.code === PLACEMENT_SQLSTATE) {
        const hint = error.hint ?? "";
        throw new OrderPlacementError(
          error.message,
          PLACEMENT_HINTS.has(hint) ? hint : PLACEMENT_SQLSTATE,
          error.details
        );
      }
      throw new Error(`Could not place the order: ${error.message}`);
    }

    const orderNumber = String(data);

    // Read the row back rather than echoing the input. place_order() recomputed
    // the subtotal and total from the locked prices, and assigned the id and
    // the number; the confirmation page should show what was actually stored.
    return (await this.getByNumber(orderNumber)) ?? { ...order, orderNumber };
  }

  async updateStatus(orderNumber: string, status: OrderStatus): Promise<void> {
    const { error } = await supabaseAdmin()
      .from("orders")
      .update({ status })
      .eq("order_number", orderNumber.trim());
    if (error) throw new Error(`Could not update order ${orderNumber}: ${error.message}`);
  }

  async updateInternalNotes(orderNumber: string, notes: string): Promise<void> {
    const { error } = await supabaseAdmin()
      .from("orders")
      .update({ internal_notes: notes })
      .eq("order_number", orderNumber.trim());
    if (error) throw new Error(`Could not save the note on ${orderNumber}: ${error.message}`);
  }
}

/* ------------------------------------------------------------------ */
/* Customers                                                           */
/* ------------------------------------------------------------------ */

export class SupabaseCustomerRepository implements CustomerRepository {
  async list(): Promise<Customer[]> {
    // Newest first. The admin screen re-sorts by whichever column the owner
    // picked, so this only has to be stable and useful as a default.
    const { data, error } = await supabaseAdmin()
      .from("customers")
      .select("id, full_name, phone, email, city, order_count, total_spent, last_order_at")
      .order("last_order_at", { ascending: false, nullsFirst: false })
      .limit(MAX_ROWS);

    if (error) throw new Error(`Could not load customers: ${error.message}`);
    return (data as unknown as CustomerRow[]).map(toCustomer);
  }
}

/* ------------------------------------------------------------------ */
/* Discounts                                                           */
/* ------------------------------------------------------------------ */

const DISCOUNT_COLUMNS =
  "id, code, type, value, min_subtotal, active, usage_count, expires_at";

export class SupabaseDiscountRepository implements DiscountRepository {
  async list(): Promise<Discount[]> {
    const { data, error } = await supabaseAdmin()
      .from("discounts")
      .select(DISCOUNT_COLUMNS)
      .order("code", { ascending: true });

    if (error) throw new Error(`Could not load discounts: ${error.message}`);
    return (data as unknown as DiscountRow[]).map(toDiscount);
  }

  async getByCode(code: string): Promise<Discount | null> {
    const wanted = codeish(code);
    if (!wanted) return null;

    // 0001 holds `code = upper(code)` with a CHECK, so upper-casing the input
    // makes this an exact match and there is no pattern to escape. Expiry is
    // checked here as well as in place_order(): if checkout applied a code the
    // transaction then refused, the shopper would see a total nobody can pay.
    const { data, error } = await supabaseAdmin()
      .from("discounts")
      .select(DISCOUNT_COLUMNS)
      .eq("code", wanted)
      .eq("active", true)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .maybeSingle();

    if (error) throw new Error(`Could not check discount code: ${error.message}`);
    return data ? toDiscount(data as unknown as DiscountRow) : null;
  }
}

/* ------------------------------------------------------------------ */

// Constructing these holds nothing: supabaseAdmin() is not called until a
// method runs, so importing this file in a build with no keys is still safe.
export const supabaseOrders = new SupabaseOrderRepository();
export const supabaseCustomers = new SupabaseCustomerRepository();
export const supabaseDiscounts = new SupabaseDiscountRepository();
