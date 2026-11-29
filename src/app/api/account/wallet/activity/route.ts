import { NextResponse } from "next/server";
import { accountsEnabled, readSession } from "@/lib/account";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// GET: the signed-in customer's latest wallet movements (top-ups, payments, refunds), newest first.
export async function GET(req: Request) {
  if (!accountsEnabled()) return NextResponse.json({ error: "Accounts aren't switched on yet." }, { status: 503 });
  const email = readSession(req.headers.get("cookie"));
  if (!email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data, error } = await supabaseAdmin()
    .from("wallet_ledger")
    .select("kind,amount_ngn,note,created_at")
    .eq("email", email)
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) return NextResponse.json({ error: "Couldn't load activity." }, { status: 500 });
  return NextResponse.json({
    activity: (data ?? []).map((r: any) => ({ kind: r.kind, amountNgn: Number(r.amount_ngn), note: r.note ?? "", at: r.created_at })),
  });
}
