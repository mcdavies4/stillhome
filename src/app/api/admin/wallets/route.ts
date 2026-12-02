import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { adminGate } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// Founder-only: the latest wallets created, with counts for today and the last 7 days.
export async function GET(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  const db = supabaseAdmin();
  const now = Date.now();
  const startOfToday = new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString();
  const weekAgo = new Date(now - 7 * 24 * 3600 * 1000).toISOString();

  const [{ data, error }, today, week] = await Promise.all([
    db.from("account_wallets")
      .select("email, account_name, bank_name, account_number, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    db.from("account_wallets").select("email", { count: "exact", head: true }).gte("created_at", startOfToday),
    db.from("account_wallets").select("email", { count: "exact", head: true }).gte("created_at", weekAgo),
  ]);
  if (error) return NextResponse.json({ error: "Could not load wallets.", hint: error.message }, { status: 500 });

  // Balance = sum of each wallet's ledger rows (credits minus debits), for the wallets listed.
  const emails = (data ?? []).map((w: any) => w.email as string);
  const balances = new Map<string, number>();
  if (emails.length) {
    const { data: rows, error: lErr } = await db.from("wallet_ledger").select("email,kind,amount_ngn").in("email", emails);
    if (lErr) return NextResponse.json({ error: "Could not load wallet balances.", hint: lErr.message }, { status: 500 });
    for (const r of (rows ?? []) as any[]) {
      const signed = r.kind === "credit" ? Number(r.amount_ngn) : -Number(r.amount_ngn);
      balances.set(r.email, (balances.get(r.email) ?? 0) + signed);
    }
  }

  return NextResponse.json(
    {
      today: today.count ?? 0,
      week: week.count ?? 0,
      total_balance_ngn: Math.round(Array.from(balances.values()).reduce((a, b) => a + b, 0)),
      wallets: (data ?? []).map((w: any) => ({
        email: w.email,
        name: w.account_name ?? null,
        bank: w.bank_name ?? null,
        account_number: w.account_number ?? null,
        balance_ngn: Math.round(balances.get(w.email) ?? 0),
        created_at: w.created_at,
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
