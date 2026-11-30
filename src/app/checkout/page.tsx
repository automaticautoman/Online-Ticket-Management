import type { Metadata } from "next";
import Link from "next/link";
import CheckoutForm from "@/components/CheckoutForm";
import { Notice, Panel, PanelHeading, outlineButton, pillInput } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { parseItems } from "@/lib/cart";
import { query } from "@/lib/db";
import { formatDateTime, formatPKR } from "@/lib/format";
import { priceOrder } from "@/lib/pricing";
import { getEvent, showDate } from "@/lib/queries/events";

export const metadata: Metadata = { title: "Checkout" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ event?: string; items?: string; code?: string }>;

function Problem({ message, eventId }: { message: string; eventId?: number }) {
  return (
    <Panel className="space-y-4">
      <PanelHeading as="h1">Checkout</PanelHeading>
      <div className="space-y-4 px-3 pb-4">
        <Notice tone="error">{message}</Notice>
        <Link href={eventId ? `/event/${eventId}#tickets` : "/#events"} className={outlineButton}>
          {eventId ? "Back to tickets" : "Browse events"}
        </Link>
      </div>
    </Panel>
  );
}

export default async function CheckoutPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const self = `/checkout?${new URLSearchParams(
    Object.entries(sp).filter(([, v]) => typeof v === "string") as [string, string][],
  )}`;
  await requireUser(self);

  const eventId = Number(sp.event);
  const lines = parseItems(sp.items);
  if (!Number.isInteger(eventId) || eventId <= 0 || !lines) {
    return <Problem message="Your ticket selection is empty or not valid." />;
  }
  const data = await getEvent(eventId);
  if (!data) return <Problem message="We couldn't find that event." />;
  const { event, categories } = data;
  if (event.status !== "Scheduled" || new Date(showDate(event)) <= new Date()) {
    return <Problem message="This event is not on sale right now." eventId={eventId} />;
  }

  const rows = [];
  for (const line of lines) {
    const cat = categories.find((c) => c.category_id === line.categoryId);
    if (!cat) return <Problem message="Some of those tickets don't belong to this event." eventId={eventId} />;
    if (line.quantity > Number(cat.quantity_left)) {
      return (
        <Problem
          message={`Only ${cat.quantity_left} ${cat.category_name} ticket${Number(cat.quantity_left) === 1 ? "" : "s"} left. Please change your selection.`}
          eventId={eventId}
        />
      );
    }
    rows.push({ ...line, name: cat.category_name, price: Number(cat.price) });
  }
  const subtotal = rows.reduce((s, r) => s + r.price * r.quantity, 0);

  // Discount preview (BR-23 / BR-24). The code is checked again when the order is placed.
  const code = (sp.code ?? "").trim();
  let percent = 0;
  let codeError = "";
  if (code) {
    const [dc] = await query<{ discount_percent: string }>(
      "select discount_percent from discount_code where upper(code) = upper($1) and is_active and valid_until > now()",
      [code],
    );
    if (dc) percent = Number(dc.discount_percent);
    else codeError = "That discount code is not valid.";
  }
  const price = priceOrder(subtotal, percent);

  return (
    <Panel className="space-y-4">
      <PanelHeading as="h1">Checkout</PanelHeading>
      <div className="grid gap-4 px-1 pb-2 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-4 rounded-[24px] bg-black p-4 sm:p-5">
          <div>
            <p className="text-sm text-tw-muted">{event.event_type}</p>
            <h2 className="text-xl font-medium">{event.title}</h2>
            <p className="text-sm text-tw-muted">
              {formatDateTime(showDate(event))} · {event.venue_name}, {event.city}
            </p>
          </div>

          <table className="w-full text-sm">
            <tbody>
              {rows.map((r) => (
                <tr key={r.categoryId} className="border-b border-tw-line">
                  <td className="py-2">
                    {r.quantity} × {r.name}
                  </td>
                  <td className="py-2 text-right">{formatPKR(r.price * r.quantity)}</td>
                </tr>
              ))}
              <tr>
                <td className="pt-3 text-tw-muted">Subtotal</td>
                <td className="pt-3 text-right">{formatPKR(price.subtotal)}</td>
              </tr>
              {percent > 0 && (
                <tr>
                  <td className="text-tw-green">Discount ({code.toUpperCase()}, {percent}%)</td>
                  <td className="text-right text-tw-green">− {formatPKR(price.discount)}</td>
                </tr>
              )}
              <tr>
                <td className="text-tw-muted">Booking fee (5%)</td>
                <td className="text-right">{formatPKR(price.fee)}</td>
              </tr>
              <tr className="text-lg font-medium">
                <td className="pt-2">Total</td>
                <td className="pt-2 text-right">{formatPKR(price.total)}</td>
              </tr>
            </tbody>
          </table>

          <form method="get" action="/checkout" className="space-y-2">
            <input type="hidden" name="event" value={eventId} />
            <input type="hidden" name="items" value={sp.items} />
            <label htmlFor="code" className="block px-1 text-sm text-neutral-300">
              Discount code
            </label>
            <div className="flex gap-2">
              <input id="code" name="code" defaultValue={code} placeholder="e.g. WELCOME10" className={pillInput} />
              <button className={outlineButton}>Apply</button>
            </div>
            {codeError && <p className="px-1 text-sm text-red-300">{codeError}</p>}
          </form>

          <Link href={`/event/${eventId}#tickets`} className="inline-block text-sm text-tw-green underline">
            Change tickets
          </Link>
        </div>

        <div className="rounded-[24px] bg-black p-4 sm:p-5">
          <CheckoutForm eventId={eventId} items={sp.items!} code={percent > 0 ? code : ""} total={price.total} />
        </div>
      </div>
    </Panel>
  );
}
