import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Panel, PanelHeading, StatusBadge, greenButton, outlineButton, pillInput } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { formatDateTime, formatPKR } from "@/lib/format";
import { getTestEvents, getTestStatusLog, type AdminEvent } from "@/lib/queries/admin";
import { advanceRefunds, changeStatus, createTestEvents, staffLogout } from "./actions";

export const metadata: Metadata = { title: "Admin console" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ done?: string; error?: string; event?: string }>;

const doneText: Record<string, string> = {
  postponed:
    "Event postponed. Ticket holders were notified on App, SMS and Email and now have 7 days to keep their tickets or take a full refund.",
  cancelled:
    "Event cancelled. Ticket holders were notified, a full refund with no fee was started for every paid order, and their QR codes are void.",
  refunds: "Refunds moved one step forward (Pending → Processing → Completed).",
  created: "Three fresh Test events were created, and tester@example.test has paid tickets for each.",
};

// datetime-local value for 14 days after the event, in Pakistan time.
function suggestedDate(e: AdminEvent) {
  const base = new Date(e.new_date ?? e.event_date).getTime() + 14 * 24 * 3600 * 1000;
  return new Date(base + 5 * 3600 * 1000).toISOString().slice(0, 16);
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-tw-panel px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-tw-muted">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

function EventRow({ e }: { e: AdminEvent }) {
  const open = e.status === "Scheduled" || e.status === "Postponed";
  return (
    <li id={`event-${e.event_id}`} className="scroll-mt-4 space-y-4 rounded-[24px] bg-black p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <StatusBadge status={e.status} />
            <span className="text-xs text-tw-muted">Event #{e.event_id}</span>
          </div>
          <Link href={`/event/${e.event_id}`} className="block text-xl font-medium hover:text-tw-green">
            {e.title}
          </Link>
          <p className="text-sm text-tw-muted">
            {e.venue_name}, {e.city} ·{" "}
            {e.status === "Postponed" && e.new_date ? (
              <>
                <s>{formatDateTime(e.event_date)}</s> → <span className="text-tw-amber">{formatDateTime(e.new_date)}</span>
              </>
            ) : (
              formatDateTime(e.event_date)
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <Stat label="Paid orders" value={e.confirmed_orders} />
        <Stat label="Valid tickets" value={e.tickets_valid} />
        <Stat label="Notifications sent" value={e.notifications} />
        <Stat
          label="Refunds open / done"
          value={`${e.refunds_open} / ${e.refunds_done}${Number(e.refunded_amount) ? ` · ${formatPKR(e.refunded_amount)}` : ""}`}
        />
        {e.status === "Postponed" && (
          <Stat label="Choices waiting / keep / refund" value={`${e.choices_open} / ${e.choices_keep} / ${e.choices_refund}`} />
        )}
      </div>

      {open && (
        <div className="grid gap-3 md:grid-cols-2">
          <form action={changeStatus} className="space-y-2 rounded-2xl border border-tw-line p-3">
            <input type="hidden" name="event_id" value={e.event_id} />
            <input type="hidden" name="status" value="Postponed" />
            <p className="text-sm font-medium text-tw-amber">{e.status === "Postponed" ? "Postpone again" : "Postpone"}</p>
            <label className="block text-xs text-tw-muted" htmlFor={`date-${e.event_id}`}>
              New date and time (Pakistan time)
            </label>
            <input
              id={`date-${e.event_id}`}
              type="datetime-local"
              name="new_date"
              required
              defaultValue={suggestedDate(e)}
              className={pillInput}
            />
            <input name="reason" placeholder="Reason (optional)" maxLength={500} className={pillInput} />
            <button className={outlineButton}>Postpone event</button>
          </form>
          <form action={changeStatus} className="space-y-2 rounded-2xl border border-tw-line p-3">
            <input type="hidden" name="event_id" value={e.event_id} />
            <input type="hidden" name="status" value="Cancelled" />
            <p className="text-sm font-medium text-red-300">Cancel</p>
            <p className="text-xs text-tw-muted">
              Every paid order gets a full refund with no fee and its tickets are voided. This can&apos;t be undone.
            </p>
            <input name="reason" placeholder="Reason (optional)" maxLength={500} className={pillInput} />
            <button className="inline-flex items-center justify-center rounded-full border border-tw-red px-5 py-2 font-medium text-red-300 transition hover:bg-tw-red hover:text-white">
              Cancel event
            </button>
          </form>
        </div>
      )}

      {e.refunds_open > 0 && (
        <form action={advanceRefunds} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="event_id" value={e.event_id} />
          <button className={outlineButton}>Advance refunds one step</button>
          <span className="text-xs text-tw-muted">Simulates the payment gateway: Pending → Processing → Completed.</span>
        </form>
      )}
    </li>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const [events, log] = await Promise.all([getTestEvents(), getTestStatusLog()]);

  return (
    <>
      <Panel className="space-y-3">
        <PanelHeading as="h1">Admin console</PanelHeading>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-1 text-sm sm:px-4">
          <p className="text-tw-muted">
            Signed in as <span className="text-white">{staff.full_name}</span> ({staff.role})
          </p>
          <form action={staffLogout}>
            <button className="rounded-full border border-tw-green px-4 py-1.5 text-sm text-tw-green hover:bg-tw-green hover:text-black">
              Sign out of console
            </button>
          </form>
        </div>
        <div className="space-y-2 px-1">
          {sp.done && doneText[sp.done] && <Notice tone="success">{doneText[sp.done]}</Notice>}
          {sp.error && <Notice tone="error">{sp.error}</Notice>}
          <Notice>
            Postpone or cancel a Test event here, then sign in on the main site as <b>tester@example.test</b> (password{" "}
            <code>password123</code>) and open{" "}
            <Link href="/my-tickets" className="text-tw-green underline">
              My Tickets
            </Link>{" "}
            to see the notification, the keep/refund choice or the automatic refund. Both sign-ins work in the same browser
            at once.
          </Notice>
        </div>

        <ul className="space-y-3">
          {events.map((e) => (
            <EventRow key={e.event_id} e={e} />
          ))}
        </ul>

        <form action={createTestEvents} className="flex flex-wrap items-center gap-3 px-3 py-2 sm:px-4">
          <button className={greenButton}>Create fresh test events</button>
          <span className="text-sm text-tw-muted">
            Adds three new Scheduled events with paid tickets for tester@example.test, so you can test again.
          </span>
        </form>
      </Panel>

      <Panel className="mt-6 space-y-3">
        <PanelHeading>Status change log</PanelHeading>
        {log.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-tw-muted">No status changes yet.</p>
        ) : (
          <ul className="space-y-2 px-1 pb-2">
            {log.map((l) => (
              <li key={l.log_id} className="rounded-2xl bg-black px-4 py-3 text-sm">
                <p>
                  <span className="font-medium">{l.title}</span>: {l.old_status} → {l.new_status}
                  {l.reason && <span className="text-tw-muted"> · {l.reason}</span>}
                </p>
                <p className="text-xs text-tw-muted">
                  {formatDateTime(l.changed_at)} by {l.changed_by ?? "unknown"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
