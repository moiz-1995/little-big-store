"use server";

import { revalidatePath } from "next/cache";
import type { OrderStatus } from "@/lib/domain/types";
import { ORDER_STATUS_LABEL } from "@/lib/format";
import { adminRepo as repo } from "@/lib/repositories";
import { requireAdmin } from "@/lib/services/require-admin";

/**
 * The two things the owner can change about an order from the Orders screen:
 * where it has got to, and the private note attached to it.
 *
 * Both start with `requireAdmin()`, which is the check this file used to only
 * ask for in a comment. A Server Function is a public POST endpoint whether or
 * not the screen that calls it was ever rendered, it is dispatched by the
 * `Next-Action` header rather than by route so `proxy.ts` never sees it, and
 * `repo.orders` reads customer names, addresses and phone numbers through the
 * service-role client with RLS bypassed.
 */

export type OrderActionResult = { ok: boolean; message: string };

const KNOWN_STATUSES = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[];

/** Long enough for a real reminder to yourself, short enough that nobody pastes a novel. */
const NOTE_MAX_CHARACTERS = 1000;

/**
 * Move an order along. `status` arrives from the owner's browser, so it is
 * checked against the list we know rather than trusted.
 */
export async function updateOrderStatus(
  orderNumber: string,
  status: OrderStatus
): Promise<OrderActionResult> {
  const refusal = await requireAdmin();
  if (refusal) return refusal;

  const number = String(orderNumber ?? "").trim();

  if (!KNOWN_STATUSES.includes(status)) {
    return {
      ok: false,
      message: "That is not a stage we use. Please pick one from the list.",
    };
  }

  const order = await repo.orders.getByNumber(number);
  if (!order) {
    return {
      ok: false,
      message: `We could not find order ${number}. Refresh the page and try again.`,
    };
  }

  await repo.orders.updateStatus(number, status);
  revalidatePath("/admin/orders");

  return {
    ok: true,
    message: `Order ${number} is now “${ORDER_STATUS_LABEL[status]}”.`,
  };
}

/**
 * Save the shop's own note on an order. This is never shown to the customer —
 * see the wording next to the box on screen.
 */
export async function saveInternalNote(
  orderNumber: string,
  note: string
): Promise<OrderActionResult> {
  const refusal = await requireAdmin();
  if (refusal) return refusal;

  const number = String(orderNumber ?? "").trim();

  const order = await repo.orders.getByNumber(number);
  if (!order) {
    return {
      ok: false,
      message: `We could not find order ${number}. Refresh the page and try again.`,
    };
  }

  const cleaned = String(note ?? "").trim().slice(0, NOTE_MAX_CHARACTERS);
  await repo.orders.updateInternalNotes(number, cleaned);
  revalidatePath("/admin/orders");

  return {
    ok: true,
    message: cleaned
      ? `Note saved on order ${number}.`
      : `Note cleared on order ${number}.`,
  };
}
