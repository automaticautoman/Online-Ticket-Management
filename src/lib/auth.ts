import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";

const COOKIE = "tw_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return "dev-only-secret";
}

const sign = (value: string) => createHmac("sha256", secret()).update(value).digest("hex");

export type SessionUser = { user_id: number; full_name: string; email: string; city: string | null };

export async function startSession(userId: number) {
  const value = `${userId}.${Date.now() + MAX_AGE * 1000}`;
  (await cookies()).set(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser(): Promise<SessionUser | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, expires, sig] = raw.split(".");
  if (!id || !/^\d+$/.test(id) || !expires || !sig) return null;
  const expected = Buffer.from(sign(`${id}.${expires}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(expires) < Date.now()) return null;
  const [user] = await query<SessionUser>(
    "select user_id, full_name, email, city from users where user_id = $1",
    [Number(id)],
  );
  return user ?? null;
}

export async function requireUser(next: string) {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

// Only allow redirects back into this site.
export const safeNext = (next: unknown) =>
  typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";

// ---------- Staff (Admin console) ----------
// A separate cookie, so a tester can be signed in as a buyer and as staff at the same time.
const STAFF_COOKIE = "tw_staff";

export type SessionStaff = { staff_id: number; full_name: string; email: string; role: string };

export async function startStaffSession(staffId: number) {
  const value = `staff-${staffId}.${Date.now() + MAX_AGE * 1000}`;
  (await cookies()).set(STAFF_COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endStaffSession() {
  (await cookies()).delete(STAFF_COOKIE);
}

// Only active Admins: they are the staff allowed to change an event's status (BR-09).
export async function getStaff(): Promise<SessionStaff | null> {
  const raw = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!raw) return null;
  const [id, expires, sig] = raw.split(".");
  if (!id?.startsWith("staff-") || !expires || !sig) return null;
  const expected = Buffer.from(sign(`${id}.${expires}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(expires) < Date.now()) return null;
  const [staff] = await query<SessionStaff>(
    "select staff_id, full_name, email, role from staff where staff_id = $1 and is_active and role = 'Admin'",
    [Number(id.slice(6))],
  );
  return staff ?? null;
}

export async function requireStaff() {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");
  return staff;
}
