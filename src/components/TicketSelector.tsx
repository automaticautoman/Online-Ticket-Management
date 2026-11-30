"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatPKR } from "@/lib/format";
import { greenButton } from "@/components/ui";
import { MAX_PER_CATEGORY } from "@/lib/cart";

type Cat = { category_id: number; category_name: string; price: string; quantity_left: number };

export default function TicketSelector({
  eventId,
  categories,
  onSale,
  closedReason,
}: {
  eventId: number;
  categories: Cat[];
  onSale: boolean;
  closedReason?: string;
}) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<number, number>>({});

  const set = (id: number, n: number, max: number) =>
    setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(n, max)) }));

  const count = Object.values(qty).reduce((a, b) => a + b, 0);
  const subtotal = categories.reduce((sum, c) => sum + (qty[c.category_id] ?? 0) * Number(c.price), 0);

  function buy() {
    const items = Object.entries(qty)
      .filter(([, n]) => n > 0)
      .map(([id, n]) => `${id}:${n}`)
      .join(",");
    router.push(`/checkout?event=${eventId}&items=${items}`);
  }

  return (
    <div>
      <ul>
        {categories.map((c) => {
          const max = Math.min(c.quantity_left, MAX_PER_CATEGORY);
          const n = qty[c.category_id] ?? 0;
          const soldOut = c.quantity_left <= 0;
          return (
            <li
              key={c.category_id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-tw-green/40 px-3 py-4 sm:px-4"
            >
              <div>
                <p className="text-lg font-medium">{c.category_name}</p>
                <p className="text-sm text-tw-muted">
                  {soldOut ? "Sold out" : c.quantity_left <= 20 ? `Only ${c.quantity_left} left` : "Available"}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-lg font-medium">{formatPKR(c.price)}</span>
                <div className="flex items-center gap-1 rounded-full bg-tw-panel px-1.5 py-1">
                  <button
                    type="button"
                    aria-label={`Remove one ${c.category_name} ticket`}
                    onClick={() => set(c.category_id, n - 1, max)}
                    disabled={!onSale || n === 0}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-tw-red text-tw-red disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="w-8 text-center tabular-nums" aria-live="polite" aria-label={`${c.category_name} quantity`}>
                    {n}
                  </span>
                  <button
                    type="button"
                    aria-label={`Add one ${c.category_name} ticket`}
                    onClick={() => set(c.category_id, n + 1, max)}
                    disabled={!onSale || soldOut || n >= max}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-white text-white disabled:opacity-30"
                  >
                    +
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-2 pt-4 sm:px-4">
        {onSale ? (
          <p className="text-tw-muted">
            {count} ticket{count === 1 ? "" : "s"} · <span className="text-lg font-medium text-white">{formatPKR(subtotal)}</span>
          </p>
        ) : (
          <p className="text-tw-amber">{closedReason}</p>
        )}
        <button type="button" onClick={buy} disabled={!onSale || count === 0} className={greenButton}>
          Buy Tickets
        </button>
      </div>
    </div>
  );
}
