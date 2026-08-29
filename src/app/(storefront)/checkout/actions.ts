"use server";

import { repo } from "@/lib/repositories";
import { COMMERCE, PROVINCES } from "@/lib/site";
import { isValidEmail, isValidPkPhone, normalizePkPhone } from "@/lib/format";
import type { Order, OrderItem } from "@/lib/domain/types";

/**
 * Place order.
 *
 * PHASE 1 — writes to the in-memory MockOrderRepository. The order is real
 * enough to appear in /admin/orders and on the confirmation page, and it is
 * flagged `isDemo: true` so nothing downstream mistakes it for a paid sale.
 * It does not survive a server restart, and no payment is taken.
 *
 * PHASE 2 — the body of this action becomes a Supabase transaction:
 * insert `orders` + `order_items`, decrement `product_variants.stock`,
 * and fire the WhatsApp/email confirmation. The signature does not change,
 * so the form does not change.
 *
 * Everything is validated HERE, on the server. The client form validates too,
 * but only so the customer gets a fast answer — this is the check that counts.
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
  const code = input.discountCode?.trim().toUpperCase();
  if (code) {
    const rule = await repo.discounts.getByCode(code);
    if (rule && (!rule.minSubtotal || subtotal >= rule.minSubtotal)) {
      if (rule.type === "percent") discount = Math.round((subtotal * rule.value) / 100);
      else if (rule.type === "fixed") discount = Math.min(subtotal, rule.value);
      else freeDelivery = true;
    }
  }

  const deliveryFee = freeDelivery ? 0 : COMMERCE.standardDeliveryFee;
  const orderNumber = await nextOrderNumber();

  const order: Order = {
    id: `o-${Date.now()}`,
    orderNumber,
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
    discountCode: discount > 0 || freeDelivery ? code : undefined,
    total: Math.max(0, subtotal - discount + deliveryFee),
    paymentMethod: input.paymentMethod,
    paymentStatus: input.paymentMethod === "cod" ? "cod_pending" : "unpaid",
    status: "new",
    customerNotes: input.notes?.trim().slice(0, 500) || undefined,
    isDemo: true,
  };

  await repo.orders.create(order);

  // Reserve the stock so the storefront reflects the sale immediately.
  for (const line of input.items) {
    const product = await repo.products.getById(line.productId);
    const variant = product?.variants.find((v) => v.id === line.variantId);
    if (product && variant) {
      await repo.products.updateStock(
        product.id,
        variant.id,
        Math.max(0, variant.stock - line.quantity)
      );
    }
  }

  return { ok: true, orderNumber };
}

/** Sequential-looking and readable over a phone call. */
async function nextOrderNumber(): Promise<string> {
  const existing = await repo.orders.list();
  const highest = existing
    .map((o) => Number(o.orderNumber.replace(/\D/g, "")))
    .filter((n) => Number.isFinite(n))
    .reduce((a, b) => Math.max(a, b), 1000);
  return `LB-${highest + 1}`;
}
