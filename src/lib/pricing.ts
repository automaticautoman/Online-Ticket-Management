// ASSUMPTION: booking fee is 5% of the discounted subtotal, rounded to whole rupees.
// The same rule is applied in SQL when an order is placed (src/app/checkout/actions.ts).
export const BOOKING_FEE_RATE = 0.05;

export function priceOrder(subtotal: number, discountPercent: number) {
  const discount = Math.round(subtotal * discountPercent) / 100;
  const fee = Math.round((subtotal - discount) * BOOKING_FEE_RATE);
  return { subtotal, discount, fee, total: subtotal - discount + fee };
}

export const PAYMENT_METHODS = ["JazzCash", "Easypaisa", "Card", "Bank Transfer", "Google Pay"] as const;
