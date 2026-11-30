"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { parseItems } from "@/lib/cart";
import { BOOKING_FEE_RATE, PAYMENT_METHODS } from "@/lib/pricing";

export type CheckoutState = { error?: string; method?: string; attempt?: number };

function friendlyError(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string; message?: string };
  if (e.code === "23514" && e.constraint === "no_overselling") {
    return "Sorry, there aren't enough tickets left for that selection. Please pick fewer tickets.";
  }
  if (e.code === "P0001") {
    if (e.message?.includes("not open for sale")) return "This event is no longer on sale.";
    if (e.message?.includes("Discount code")) return "That discount code is not valid any more.";
    if (e.message?.includes("is not part of event")) return "Those tickets don't belong to this event.";
  }
  return null;
}

// Places the order, its items and one (simulated) payment attempt in a single transaction.
// The database triggers do the rest: price capture, stock, totals, tickets.
export async function placeOrder(prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  const result = await placeOrderInner(fd);
  // Keep the chosen payment method when the form re-renders with an error.
  return { ...result, method: String(fd.get("payment_method") ?? ""), attempt: Date.now() };
}

async function placeOrderInner(fd: FormData): Promise<CheckoutState> {
  const user = await getUser();
  if (!user) return { error: "Your session expired. Please sign in again." };

  const eventId = Number(fd.get("event"));
  const items = parseItems(fd.get("items"));
  const code = String(fd.get("code") ?? "").trim();
  const method = String(fd.get("payment_method") ?? "");
  const simulateFailure = fd.get("simulate_failure") === "on";

  if (!Number.isInteger(eventId) || eventId <= 0 || !items) return { error: "Your ticket selection is not valid." };
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) return { error: "Choose a payment method." };

  const client = await pool.connect();
  let orderId: number;
  let failed = false;
  try {
    await client.query("begin");

    let codeId: number | null = null;
    if (code) {
      const r = await client.query<{ code_id: number }>(
        "select code_id from discount_code where upper(code) = upper($1) and is_active and valid_until > now()",
        [code],
      );
      if (!r.rows[0]) {
        await client.query("rollback");
        return { error: "That discount code is not valid." };
      }
      codeId = r.rows[0].code_id;
    }

    const o = await client.query<{ order_id: number }>(
      "insert into orders (user_id, event_id, discount_code_id) values ($1, $2, $3) returning order_id",
      [user.user_id, eventId, codeId],
    );
    orderId = o.rows[0].order_id;

    for (const line of items) {
      await client.query("insert into order_item (order_id, category_id, quantity) values ($1, $2, $3)", [
        orderId,
        line.categoryId,
        line.quantity,
      ]);
    }

    const t = await client.query<{ total_amount: string }>(
      `update orders set booking_fee = round((subtotal - discount_amount) * $2)
        where order_id = $1 returning total_amount`,
      [orderId, BOOKING_FEE_RATE],
    );

    const reference = `SIM-${randomBytes(6).toString("hex").toUpperCase()}`;
    if (simulateFailure) {
      // BR-20 / BR-22: keep the failed attempt and release the reserved tickets.
      await client.query(
        "insert into payment (order_id, payment_method, amount, gateway_reference, payment_status) values ($1, $2, $3, $4, 'Failed')",
        [orderId, method, t.rows[0].total_amount, reference],
      );
      await client.query("update orders set order_status = 'Failed' where order_id = $1", [orderId]);
      failed = true;
    } else {
      // BR-17 / BR-18: a successful payment confirms the order and issues tickets.
      await client.query(
        "insert into payment (order_id, payment_method, amount, gateway_reference, payment_status) values ($1, $2, $3, $4, 'Successful')",
        [orderId, method, t.rows[0].total_amount, reference],
      );
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback").catch(() => {});
    const message = friendlyError(err);
    if (message) return { error: message };
    console.error("placeOrder failed", err);
    return { error: "Something went wrong while placing your order. Nothing was charged." };
  } finally {
    client.release();
  }

  redirect(`/my-tickets?order=${orderId}${failed ? "&payment=failed" : ""}#order-${orderId}`);
}
