import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/health  checks that the app can reach PostgreSQL.
export async function GET() {
  try {
    const [row] = await query<{ now: string }>("select now()");
    return NextResponse.json({ ok: true, db: "connected", time: row.now });
  } catch (err) {
    return NextResponse.json(
      { ok: false, db: "unreachable", error: (err as Error).message },
      { status: 500 },
    );
  }
}
