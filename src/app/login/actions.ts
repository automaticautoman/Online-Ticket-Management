"use server";

import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { endSession, safeNext, startSession } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";

// values echoes back what was typed (never passwords) so a failed submit doesn't clear the form.
export type FormState = { error?: string; values?: Record<string, string>; attempt?: number };

const keep = (fd: FormData, names: string[]) =>
  Object.fromEntries(names.map((n) => [n, String(fd.get(n) ?? "")]));

const field = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = field(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const fail = (error: string): FormState => ({ error, values: keep(fd, ["email"]), attempt: Date.now() });
  if (!email || !password) return fail("Enter your email and password.");

  const [user] = await query<{ user_id: number; password_hash: string }>(
    "select user_id, password_hash from users where lower(email) = $1",
    [email],
  );
  if (!user || !verifyPassword(password, user.password_hash)) {
    return fail("That email and password don't match an account.");
  }
  await startSession(user.user_id);
  redirect(safeNext(fd.get("next")));
}

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const fullName = field(fd, "full_name");
  const email = field(fd, "email").toLowerCase();
  const phone = field(fd, "phone");
  const city = field(fd, "city");
  const password = String(fd.get("password") ?? "");
  const fail = (error: string): FormState => ({
    error,
    values: keep(fd, ["full_name", "email", "phone", "city"]),
    attempt: Date.now(),
  });

  // BR-02: name, email and phone are required before ordering.
  if (!fullName || !email || !phone) return fail("Name, email and phone are required.");
  if (fullName.length > 100) return fail("Name must be 100 characters or fewer.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) return fail("Enter a valid email address.");
  if (!/^[0-9+\-\s]{7,20}$/.test(phone)) return fail("Enter a valid phone number.");
  if (city.length > 50) return fail("City must be 50 characters or fewer.");
  if (password.length < 8) return fail("Password must be at least 8 characters.");

  let userId: number;
  try {
    const [row] = await query<{ user_id: number }>(
      `insert into users (full_name, email, phone, password_hash, city)
       values ($1, $2, $3, $4, nullif($5, '')) returning user_id`,
      [fullName, email, phone, hashPassword(password), city],
    );
    userId = row.user_id;
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return fail("An account with this email already exists.");
    throw err;
  }
  await startSession(userId);
  redirect(safeNext(fd.get("next")));
}

export async function logout() {
  await endSession();
  redirect("/");
}
