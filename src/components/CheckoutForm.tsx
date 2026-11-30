"use client";

import { useActionState } from "react";
import { placeOrder } from "@/app/checkout/actions";
import { Notice, greenButton } from "@/components/ui";
import { formatPKR } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/pricing";

export default function CheckoutForm({
  eventId,
  items,
  code,
  total,
}: {
  eventId: number;
  items: string;
  code: string;
  total: number;
}) {
  const [state, action, pending] = useActionState(placeOrder, {});
  return (
    <form key={state.attempt ?? 0} action={action} className="space-y-4">
      <input type="hidden" name="event" value={eventId} />
      <input type="hidden" name="items" value={items} />
      <input type="hidden" name="code" value={code} />

      <fieldset className="space-y-2">
        <legend className="mb-2 px-1 text-lg font-medium">Payment method</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {PAYMENT_METHODS.map((m, i) => (
            <label
              key={m}
              className="flex cursor-pointer items-center gap-3 rounded-full border border-tw-line bg-black px-4 py-2.5 has-[:checked]:border-tw-green has-[:checked]:text-tw-green"
            >
              <input type="radio" name="payment_method" value={m} defaultChecked={state.method ? state.method === m : i === 0} className="accent-tw-green" />
              {m}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex items-start gap-3 rounded-2xl bg-black px-4 py-3 text-sm text-tw-muted">
        <input type="checkbox" name="simulate_failure" className="mt-1 accent-tw-red" />
        <span>
          Simulate a failed payment (demo). The attempt is recorded, the order is marked Failed and the tickets go back
          on sale.
        </span>
      </label>

      {state.error && <Notice tone="error">{state.error}</Notice>}

      <button className={`${greenButton} w-full text-lg`} disabled={pending}>
        {pending ? "Processing payment…" : `Pay ${formatPKR(total)}`}
      </button>
      <p className="text-center text-xs text-tw-muted">
        Payments are simulated. No real money is charged.
      </p>
    </form>
  );
}
