"use server";

import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { endStaffSession, requireStaff, startStaffSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { TEST_ORGANIZER_EMAIL } from "@/lib/queries/admin";
import type { FormState } from "@/app/login/actions";

export async function staffLogin(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const fail = (error: string): FormState => ({ error, values: { email }, attempt: Date.now() });
  if (!email || !password) return fail("Enter your email and password.");

  const [staff] = await query<{ staff_id: number; password_hash: string; role: string; is_active: boolean }>(
    "select staff_id, password_hash, role, is_active from staff where lower(email) = $1",
    [email],
  );
  if (!staff || !verifyPassword(password, staff.password_hash)) {
    return fail("That email and password don't match a staff account.");
  }
  if (!staff.is_active || staff.role !== "Admin") return fail("Only active Admin accounts can use this console.");
  await startStaffSession(staff.staff_id);
  redirect("/admin");
}

export async function staffLogout() {
  await endStaffSession();
  redirect("/admin/login");
}

function back(params: Record<string, string | number>): never {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  redirect(`/admin?${qs}${params.event ? `#event-${params.event}` : ""}`);
}

// Database errors raised by the business rules are written for people, so show them as they are.
const message = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong.");

async function isTestEvent(eventId: number) {
  const rows = await query(
    `select 1 from event e join organizer g on g.organizer_id = e.organizer_id
      where e.event_id = $1 and g.contact_email = $2`,
    [eventId, TEST_ORGANIZER_EMAIL],
  );
  return rows.length > 0;
}

// BR-09 / BR-10: postpone or cancel through change_event_status(), which logs the change and
// fires the refund engine (notifications, refunds or keep/refund choices).
export async function changeStatus(fd: FormData) {
  const staff = await requireStaff();
  const eventId = Number(fd.get("event_id"));
  const status = String(fd.get("status"));
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 500) || null;
  const newDateRaw = String(fd.get("new_date") ?? "");

  if (!Number.isInteger(eventId) || !["Postponed", "Cancelled"].includes(status)) back({ error: "Invalid request." });
  if (!(await isTestEvent(eventId))) back({ error: "This console only changes Test Promotions events." });

  let newDate: string | null = null;
  if (status === "Postponed") {
    // The picker gives Pakistan local time without a zone.
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(newDateRaw)) back({ error: "Pick the new date and time.", event: eventId });
    newDate = `${newDateRaw}:00+05:00`;
    if (new Date(newDate).getTime() <= Date.now()) back({ error: "The new date must be in the future.", event: eventId });
  }

  let error: string | null = null;
  try {
    await query("select change_event_status($1, $2, $3, null, $4, $5)", [eventId, status, newDate, staff.staff_id, reason]);
  } catch (err) {
    error = message(err);
  }
  back(error ? { error, event: eventId } : { done: status.toLowerCase(), event: eventId });
}

// Moves this event's open refunds one step: Pending -> Processing -> Completed (Failed retries as Processing).
// Completing a refund marks the order Refunded (trg_refund_status).
export async function advanceRefunds(fd: FormData) {
  const staff = await requireStaff();
  const eventId = Number(fd.get("event_id"));
  if (!Number.isInteger(eventId) || !(await isTestEvent(eventId))) back({ error: "Invalid request." });

  let error: string | null = null;
  try {
    await query(
      `update refund_request r
          set status = case r.status when 'Processing' then 'Completed' else 'Processing' end,
              handled_by = $2
         from orders o
        where o.order_id = r.order_id and o.event_id = $1 and r.status <> 'Completed'`,
      [eventId, staff.staff_id],
    );
  } catch (err) {
    error = message(err);
  }
  back(error ? { error, event: eventId } : { done: "refunds", event: eventId });
}

// A cancelled event can't be changed back, so testing again needs new events.
export async function createTestEvents() {
  await requireStaff();
  let error: string | null = null;
  try {
    await query("select create_status_test_events()");
  } catch (err) {
    error = message(err);
  }
  back(error ? { error } : { done: "created" });
}
