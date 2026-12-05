import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/security";
import { sweepHolds } from "@/lib/tv-reconfirm";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Refunds TV renewals held for a customer choice that went unanswered. Auth: Bearer <CRON_SECRET>.
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try { return NextResponse.json(await sweepHolds()); }
  catch (e: any) { console.error("[cron/tv-holds] failed", e?.message ?? e); return NextResponse.json({ error: "failed" }, { status: 500 }); }
}
