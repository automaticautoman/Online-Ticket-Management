import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import AutoRefresh from "@/components/AutoRefresh";
import { Notice, Panel, PanelHeading, StatusBadge, greenButton, outlineButton } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatDate, formatDateTime, formatPKR } from "@/lib/format";
import {
  getMyNotifications,
  getMyOrders,
  getMyRecommendations,
  type MyOrder,
  type MyTicket,
} from "@/lib/queries/tickets";
import { chooseForPostponedEvent } from "./actions";

export const metadata: Metadata = { title: "My Tickets" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ order?: string; payment?: string; choice?: string }>;

const refundText: Record<string, string> = {
  Pending: "Refund started. Waiting to be sent to your original payment method.",
  Processing: "Refund is being processed.",
  Completed: "Refund completed.",
  Failed: "Refund hit a problem. Our team has been alerted and will fix it.",
};

function OrderStatus({ order }: { order: MyOrder }) {
  const map: Record<string, string> = {
    Confirmed: "text-tw-green",
    Refunded: "text-sky-300",
    Failed: "text-red-300",
    Pending: "text-tw-amber",
  };
  return <span className={`font-medium ${map[order.order_status]}`}>{order.order_status}</span>;
}

async function TicketCard({ ticket, eventCancelled }: { ticket: MyTicket; eventCancelled: boolean }) {
  const usable = ticket.is_valid && !eventCancelled;
  const qr = await QRCode.toDataURL(ticket.qr_code, { margin: 1, width: 240 });
  return (
    <li className="flex items-center gap-4 rounded-2xl border border-tw-line bg-tw-panel p-3">
      <div className="relative shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
        <img
          src={qr}
          alt={usable ? `QR code for ticket ${ticket.ticket_id}` : `Voided QR code for ticket ${ticket.ticket_id}`}
          width={96}
          height={96}
          className={`rounded-lg bg-white ${usable ? "" : "opacity-25 grayscale"}`}
        />
        {!usable && (
          <span className="absolute inset-0 flex items-center justify-center text-sm font-bold tracking-widest text-tw-red">
            VOID
          </span>
        )}
      </div>
      <div className="min-w-0 text-sm">
        <p className="font-medium">{ticket.category_name}</p>
        <p className="truncate text-xs text-tw-muted">{ticket.qr_code}</p>
        <p className={usable ? "text-tw-green" : "text-red-300"}>
          {!usable ? "Not valid for entry" : ticket.scanned ? "Already used at the gate" : "Valid for entry"}
        </p>
      </div>
    </li>
  );
}

export default async function MyTicketsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser("/my-tickets");
  const sp = await searchParams;
  const [{ orders, lines, tickets }, recs, notes] = await Promise.all([
    getMyOrders(user.user_id),
    getMyRecommendations(user.user_id),
    getMyNotifications(user.user_id),
  ]);
  const justPlaced = Number(sp.order);

  return (
    <>
      <AutoRefresh />
      <Panel className="space-y-3">
        <PanelHeading as="h1">My Tickets</PanelHeading>
        <div className="space-y-2 px-1">
          {justPlaced > 0 && sp.payment === "failed" && (
            <Notice tone="error">
              Payment for order #{justPlaced} failed, so no tickets were issued and nothing was charged. The seats went
              back on sale. You can try again from the event page.
            </Notice>
          )}
          {justPlaced > 0 && sp.payment !== "failed" && orders.some((o) => o.order_id === justPlaced) && (
            <Notice tone="success">Payment successful. Your tickets for order #{justPlaced} are below.</Notice>
          )}
          {sp.choice === "keep" && <Notice tone="success">Done. Your tickets are kept for the new date.</Notice>}
          {sp.choice === "refund" && (
            <Notice tone="success">Done. A full refund has started and those tickets are now void.</Notice>
          )}
          {(sp.choice === "closed" || sp.choice === "invalid") && (
            <Notice tone="error">That choice was already made or is no longer open.</Notice>
          )}
        </div>

        {orders.length === 0 ? (
          <div className="space-y-4 px-3 py-10 text-center">
            <p className="text-tw-muted">You haven&apos;t bought any tickets yet.</p>
            <Link href="/#events" className={greenButton}>Browse events</Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {orders.map((o) => {
              const orderLines = lines.filter((l) => l.order_id === o.order_id);
              const orderTickets = tickets.filter((t) => t.order_id === o.order_id);
              const when = o.event_status === "Postponed" && o.new_date ? o.new_date : o.event_date;
              const choiceOpen =
                o.has_choice && o.choice === null && o.event_status === "Postponed" && o.order_status === "Confirmed";
              return (
                <li
                  key={o.order_id}
                  id={`order-${o.order_id}`}
                  className={`scroll-mt-4 space-y-4 rounded-[24px] bg-black p-4 sm:p-5 ${
                    o.order_id === justPlaced ? "ring-2 ring-tw-green" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={o.event_status} />
                        <span className="text-xs text-tw-muted">Order #{o.order_id}</span>
                      </div>
                      <Link href={`/event/${o.event_id}`} className="block text-xl font-medium hover:text-tw-green">
                        {o.title}
                      </Link>
                      <p className="text-sm text-tw-muted">
                        {formatDateTime(when)} · {o.venue_name}, {o.city}
                      </p>
                      {o.event_status === "Postponed" && o.new_date && (
                        <p className="text-sm text-tw-amber">Moved from {formatDate(o.event_date)}</p>
                      )}
                    </div>
                    <div className="text-right text-sm">
                      <p>
                        Order: <OrderStatus order={o} />
                      </p>
                      <p className="text-lg font-medium">{formatPKR(o.total_amount)}</p>
                      <p className="text-tw-muted">
                        {o.payment_method ?? "No payment"} · {formatDate(o.order_date)}
                      </p>
                    </div>
                  </div>

                  <div className="text-sm text-neutral-300">
                    {orderLines.map((l) => (
                      <span key={l.category_name} className="mr-4 inline-block">
                        {l.quantity} × {l.category_name} @ {formatPKR(l.unit_price)}
                      </span>
                    ))}
                    {Number(o.discount_amount) > 0 && (
                      <span className="mr-4 inline-block text-tw-green">Discount − {formatPKR(o.discount_amount)}</span>
                    )}
                    <span className="inline-block text-tw-muted">Booking fee {formatPKR(o.booking_fee)}</span>
                  </div>

                  {choiceOpen && (
                    <div className="space-y-3 rounded-2xl border border-tw-amber/60 bg-tw-amber/10 p-4">
                      <p className="text-sm text-amber-100">
                        This event was postponed to <strong>{formatDateTime(when)}</strong>. Keep your tickets for the new
                        date, or take a full refund of {formatPKR(o.total_amount)} with no fee.
                        {o.choice_deadline && (
                          <> If you don&apos;t choose by {formatDate(o.choice_deadline)}, your tickets are kept.</>
                        )}
                      </p>
                      <form action={chooseForPostponedEvent} className="flex flex-wrap gap-2">
                        <input type="hidden" name="event_id" value={o.event_id} />
                        <button name="choice" value="Keep" className={greenButton}>
                          Keep my tickets
                        </button>
                        <button name="choice" value="Refund" className={outlineButton}>
                          Refund me
                        </button>
                      </form>
                    </div>
                  )}
                  {o.choice === "Keep" && (
                    <p className="text-sm text-tw-muted">You chose to keep your tickets for the new date.</p>
                  )}

                  {o.refund_status && (
                    <div className="space-y-2 rounded-2xl border border-sky-400/40 bg-sky-400/10 p-4 text-sm">
                      <div className="flex flex-wrap justify-between gap-2">
                        <p className="font-medium text-sky-200">
                          Refund {o.refund_status} · {formatPKR(o.refund_amount ?? 0)}
                        </p>
                        <p className="text-sky-200/80">
                          {o.refund_trigger === "Auto-Cancel" ? "Automatic, event cancelled" : "You chose a refund"}
                        </p>
                      </div>
                      <RefundSteps status={o.refund_status} />
                      <p className="text-sky-100/80">
                        {refundText[o.refund_status]} No fee was deducted. It goes back to your {o.payment_method}.
                      </p>
                    </div>
                  )}

                  {o.order_status === "Failed" && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-red-300">Payment failed. No tickets were issued.</p>
                      <Link href={`/event/${o.event_id}#tickets`} className={outlineButton}>
                        Try again
                      </Link>
                    </div>
                  )}

                  {orderTickets.length > 0 && (
                    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {orderTickets.map((t) => (
                        <TicketCard key={t.ticket_id} ticket={t} eventCancelled={o.event_status === "Cancelled"} />
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {recs.length > 0 && (
        <Panel className="space-y-3">
          <PanelHeading>Recommended for you</PanelHeading>
          <ul className="grid gap-3 sm:grid-cols-2">
            {recs.map((r) => (
              <li key={r.event_id} className="flex flex-col justify-between gap-3 rounded-[24px] bg-black p-4">
                <div>
                  <p className="text-xs text-tw-muted">
                    {r.event_type} · {r.city} · because {r.source_title} changed
                  </p>
                  <Link href={`/event/${r.event_id}`} className="text-lg font-medium hover:text-tw-green">
                    {r.title}
                  </Link>
                  <p className="text-sm text-tw-muted">
                    {formatDateTime(r.show_date)} · {r.venue_name}
                  </p>
                </div>
                {r.code && (
                  <p className="rounded-full border border-dashed border-tw-green px-4 py-2 text-center text-sm">
                    <span className="font-semibold text-tw-green">{r.code}</span> for {Number(r.discount_percent)}% off,
                    until {formatDate(r.valid_until!)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {notes.length > 0 && (
        <Panel className="space-y-3">
          <PanelHeading>Notifications</PanelHeading>
          <ul className="space-y-2 px-1 pb-1">
            {notes.map((n) => (
              <li key={n.notification_id} className="rounded-2xl bg-black px-4 py-3 text-sm">
                <p>{n.message_body}</p>
                <p className="mt-1 text-xs text-tw-muted">
                  {formatDateTime(n.sent_at)} · also sent by SMS and email
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function RefundSteps({ status }: { status: string }) {
  const steps = ["Pending", "Processing", "Completed"];
  const reached = status === "Failed" ? 1 : steps.indexOf(status);
  return (
    <ol className="flex items-center gap-2 text-xs" aria-label="Refund progress">
      {steps.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-2">
          <span
            className={`h-2 flex-1 rounded-full ${
              status === "Failed" && i === 1 ? "bg-tw-red" : i <= reached ? "bg-sky-300" : "bg-white/15"
            }`}
          />
          <span className={i <= reached ? "text-sky-100" : "text-white/40"}>
            {status === "Failed" && i === 1 ? "Failed" : s}
          </span>
        </li>
      ))}
    </ol>
  );
}
