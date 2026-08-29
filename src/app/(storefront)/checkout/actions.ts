"use server";

import { repo } from "@/lib/repositories";
import { OrderPlacementError } from "@/lib/repositories/supabase-commerce";
import { COMMERCE, PROVINCES } from "@/lib/site";
import { isValidEmail, isValidPkPhone, normalizePkPhone } from "@/lib/format";
import type { Order, OrderItem } from "@/lib/domain/types";

/**
 * Place order.
 *
 * Everything is validated and priced HERE, on the server. The client form
 * validates too, but only so the customer gets a fast answer — this is the
 * check that counts, and no amount from the browser is read.
 *
 * The repository writes it. Against Supabase that is one transaction —
 * place_order() locks the variants, re-derives every figure below from the
 * database, writes the order and takes the stock — so this action does NOT
 * decrement stock itself and does NOT invent an order number: the number comes
 * from a sequence and comes back out of `create`. Against the in-memory mock
 * the write is just a push, and the provisional number below is the one that
 * sticks.
 */

export interface PlaceOrderInput {
  fullName: string;
  phone: string;
  email?: string;
  address: string;
  area?: string;
  city: string;
  province: string;
  postalCode?: string;
  notes?: string;
  paymentMethod: string;
  discountCode?: string;
  items: Array<{
    productId: string;
    variantId: string;
    quantity: number;
  }>;
}

export type PlaceOrderResult =
  | { ok: true; orderNumber: string }
  | { ok: false; fieldErrors: Record<string, string>; formError?: string };

const LIVE_METHODS = new Set(["cod", "bank_transfer"]);

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const fieldErrors: Record<string, string> = {};

  const fullName = input.fullName?.trim() ?? "";
  if (fullName.length < 2) fieldErrors.fullName = "Please enter your full name.";
  if (fullName.length > 80) fieldErrors.fullName = "That name is too long.";

  const phone = normalizePkPhone(input.phone ?? "");
  if (!isValidPkPhone(phone)) {
    fieldErrors.phone = "Enter a Pakistani mobile number, like 0300 1234567.";
  }

  const email = input.email?.trim();
  if (email && !isValidEmail(email)) {
    fieldErrors.email = "That email address does not look right.";
  }

  const address = input.address?.trim() ?? "";
  if (address.length < 8) {
    fieldErrors.address = "Please give a full address — house or flat number, street and area.";
  }

  const city = input.city?.trim() ?? "";
  if (city.length < 2) fieldErrors.city = "Please enter your city.";

  const province = input.province?.trim() ?? "";
  if (!PROVINCES.includes(province as (typeof PROVINCES)[number])) {
    fieldErrors.province = "Please choose a province.";
  }

  if (!LIVE_METHODS.has(input.paymentMethod)) {
    fieldErrors.paymentMethod = "Choose Cash on Delivery or Bank Transfer.";
  }

  if (!input.items?.length) {
    return { ok: false, fieldErrors, formError: "Your bag is empty." };
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  /* ---- price on the server; never trust an amount from the browser ---- */
  const items: OrderItem[] = [];
  for (const line of input.items) {
    const product = await repo.products.getById(line.productId);
    if (!product || product.status !== "published") {
      return { ok: false, fieldErrors: {}, formError: "One of the items is no longer available. Please review your bag." };
    }
    const variant = product.variants.find((v) => v.id === line.variantId);
    if (!variant) {
      return { ok: false, fieldErrors: {}, formError: "One of the options is no longer available. Please review your bag." };
    }

    const qty = Math.max(1, Math.min(Math.floor(line.quantity), variant.stock || 1));
    if (variant.stock <= 0 && !product.backordersAllowed) {
      return {
        ok: false,
        fieldErrors: {},
        formError: `${product.name} in ${variant.colorName} has just sold out. Please remove it and try again.`,
      };
    }

    const unitPrice = variant.priceOverride ?? product.price;
    items.push({
      productId: product.id,
      productName: product.name,
      variantLabel: variant.colorName,
      sku: variant.sku,
      quantity: qty,
      unitPrice,
      lineTotal: unitPrice * qty,
      imageSrc: product.images.find((i) => i.colorName === variant.colorName)?.src
        ?? product.images[0]?.src,
    });
  }

  const subtotal = items.reduce((n, i) => n + i.lineTotal, 0);

  let discount = 0;
  let freeDelivery = subtotal >= COMMERCE.freeDeliveryThreshold;
  // Only a code that actually resolved to a rule and cleared its minimum gets
  // recorded. Recording whatever the shopper typed whenever `freeDelivery` is
  // true meant every order over the threshold carried the shopper's typo into
  // the database — and place_order() refuses an order whose code matches no
  // rule, so a typo on a large order used to lose the whole sale.
  let appliedCode: string | undefined;
  const code = input.discountCode?.trim().toUpperCase();
  if (code) {
    const rule = await repo.discounts.getByCode(code);
    if (rule && (!rule.minSubtotal || subtotal >= rule.minSubtotal)) {
      if (rule.type === "percent") discount = Math.round((subtotal * rule.value) / 100);
      else if (rule.type === "fixed") discount = Math.min(subtotal, rule.value);
      else freeDelivery = true;
      // The stored spelling, not the typed one — place_order() looks the rule
      // up again by this exact string.
      appliedCode = rule.code;
    }
  }

  const deliveryFee = freeDelivery ? 0 : COMMERCE.standardDeliveryFee;

  const order: Order = {
    id: `o-${Date.now()}`,
    orderNumber: provisionalOrderNumber(),
    createdAt: new Date().toISOString(),
    customer: {
      fullName,
      phone,
      email: email || undefined,
      address,
      area: input.area?.trim() || undefined,
      city,
      province,
      postalCode: input.postalCode?.trim() || undefined,
    },
    items,
    subtotal,
    deliveryFee,
    discount,
    discountCode: appliedCode,
    total: Math.max(0, subtotal - discount + deliveryFee),
    paymentMethod: input.paymentMethod,
    paymentStatus: input.paymentMethod === "cod" ? "cod_pending" : "unpaid",
    status: "new",
    customerNotes: input.notes?.trim().slice(0, 500) || undefined,
    isDemo: true,
  };

  try {
    // The stock is taken inside this call, not after it. Reserving it here as
    // well would decrement every variant twice.
    const placed = await repo.orders.create(order);
    return { ok: true, orderNumber: placed.orderNumber };
  } catch (e) {
    // A refusal, not a fault: the last unit went to somebody else, or a price
    // moved while the shopper was filling the form. The message is written for
    // them already.
    if (e instanceof OrderPlacementError) {
      return { ok: false, fieldErrors: {}, formError: e.message };
    }
    throw e;
  }
}

/**
 * A label, not the order number. Supabase assigns the real one from a sequence
 * inside place_order() — the only generator two simultaneous checkouts cannot
 * both win — and `create` hands it back. This exists for the in-memory mock,
 * which stores the order exactly as given, and it starts where the demo orders
 * in src/data/orders.ts stop so nothing in the admin list collides.
 */
let provisional = 1041;
const provisionalOrderNumber = () => `LB-${++provisional}`;
