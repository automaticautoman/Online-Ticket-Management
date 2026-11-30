import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

// BR-29: run daily by Vercel Cron (see vercel.json). Unanswered choices become Keep after 7 days.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const [row] = await query<{ updated: number }>("select apply_postponement_defaults() as updated");
  return NextResponse.json({ ok: true, defaulted_to_keep: row.updated });
}
