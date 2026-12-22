// GET /api/admin — founder dashboard summary (read-only).
// Auth: Authorization: Bearer <ADMIN_PASSWORD>  (see src/lib/admin-auth.ts)

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { adminGate } from "@/lib/admin-auth";
import { balanceOf, activeProvider, billsConfigured, billsTestMode, providerLabel, type BillsProviderName } from "@/lib/bills";
import { plugngBalanceReport } from "@/lib/plugng-bills";
import { ngnFeeSettings } from "@/lib/ngn-fee";
import { paystackIsTestMode } from "@/lib/paystack";
import { ngnPayProvider } from "@/lib/flwpay";
import { econOfOrder, loadSettings } from "@/lib/finance";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Row = {
  id: string;
  email: string | null;
  status: string;
  biller_name: string;
  identifier: string;
  amount_ngn: number | string;
  amount_gbp_pence: number | null;
  service_fee_local: number | string | null;
  payment_provider: string | null;
  currency: string | null;
  created_at: string;
  error: string | null;
  commission_ngn?: number | string | null;
  processor_fee_ngn?: number | string | null;
};

const COLS =
  "id,email,status,biller_name,identifier,amount_ngn,amount_gbp_pence,service_fee_local,payment_provider,currency,created_at,error,commission_ngn,processor_fee_ngn";

// Supabase returns at most 1000 rows per request, so page through the window.
// Test orders (sandbox / test card) are left out unless asked for, so they never count as real money.
// If migration 0017 has not been run yet there is no is_test column; then everything is counted, as before.
async function fetchOrders(sinceIso: string, includeTest: boolean): Promise<Row[]> {
  const db = supabaseAdmin();
  const out: Row[] = [];
  let useFilter = !includeTest;
  for (let page = 0; page < 8; page++) {
    const run = () => {
      let q = db.from("orders").select(COLS).gte("created_at", sinceIso);
      if (useFilter) q = q.eq("is_test", false);
      return q.order("created_at", { ascending: false }).range(page * 1000, page * 1000 + 999);
    };
    let { data, error } = await run();
    if (error && useFilter && /is_test/.test(error.message ?? "")) {
      useFilter = false;
      ({ data, error } = await run());
    }
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const ymd = (iso: string) => iso.slice(0, 10);

export async function GET(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;

  try {
    const now = Date.now();
    const since = new Date(now - 35 * 86400_000).toISOString();
    const includeTest = new URL(req.url).searchParams.get("test") === "1" || billsTestMode();
    const all = await fetchOrders(since, includeTest);
    const { settings } = await loadSettings();

    // Naira orders are paid through Paystack or Flutterwave (the fee estimate below is Paystack's; close enough for Flutterwave).
    const isNgnPaystack = (o: Row) => o.payment_provider === "paystack" || o.payment_provider === "flutterwave" || o.payment_provider === "paygrid";
    const fulfilled = all.filter((o) => o.status === "fulfilled");
    const inWindow = (o: Row, days: number) => now - new Date(o.created_at).getTime() < days * 86400_000;

    const windowStats = (days: number) => {
      const w = fulfilled.filter((o) => inWindow(o, days));
      const ps = w.filter(isNgnPaystack);
      const feeNgn = ps.reduce((a, o) => a + num(o.service_fee_local), 0);
      const collectedNgn = ps.reduce((a, o) => a + num(o.amount_ngn) + num(o.service_fee_local), 0);
      // Same maths as the finance page: service fee + our margin (commission) minus the card processor's charge.
      // Commission is exact once synced, estimated from Settings before that. Processor fee is actual once synced.
      const netNgn = ps.reduce((a, o) => a + econOfOrder(o as any, settings).gross, 0);
      const gbp = w.filter((o) => !isNgnPaystack(o));
      return {
        orders: w.length,
        delivered_ngn: w.reduce((a, o) => a + num(o.amount_ngn), 0),
        fee_ngn: feeNgn,
        collected_ngn: collectedNgn,
        est_net_ngn: Math.round(netNgn),
        gbp_orders: gbp.length,
        gbp_revenue: gbp.reduce((a, o) => a + num(o.amount_gbp_pence), 0) / 100,
      };
    };

    // 14-day series (UTC days)
    const series: { day: string; orders: number; delivered_ngn: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const day = new Date(now - i * 86400_000).toISOString().slice(0, 10);
      const d = fulfilled.filter((o) => ymd(o.created_at) === day);
      series.push({ day, orders: d.length, delivered_ngn: d.reduce((a, o) => a + num(o.amount_ngn), 0) });
    }

    const statusCounts = all.filter((o) => inWindow(o, 30)).reduce((acc: Record<string, number>, o) => {
      acc[o.status] = (acc[o.status] ?? 0) + 1;
      return acc;
    }, {});

    // Needs attention: unresolved states, plus orders stuck in "paid" for > 5 minutes.
    const attention = all
      .filter(
        (o) =>
          o.status === "needs_review" ||
          o.status === "refund_failed" ||
          (o.status === "paid" && now - new Date(o.created_at).getTime() > 5 * 60_000)
      )
      .slice(0, 25);

    const recentFailures = all.filter((o) => o.status === "failed_refunded" && inWindow(o, 7)).slice(0, 10);

    // Top billers (30d, fulfilled)
    const byBiller: Record<string, { orders: number; ngn: number }> = {};
    for (const o of fulfilled.filter((o) => inWindow(o, 30))) {
      const k = o.biller_name || "Unknown";
      byBiller[k] ??= { orders: 0, ngn: 0 };
      byBiller[k].orders += 1;
      byBiller[k].ngn += num(o.amount_ngn);
    }
    const topBillers = Object.entries(byBiller)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.ngn - a.ngn)
      .slice(0, 8);

    // Wallet balances: the default bills provider, plus SMEPlug (airtime and data), AutoSyncNG (electricity and TV) and Paybeta (exams).
    // Each has its own alert level (LOW_BALANCE_SMEPLUG_NGN / LOW_BALANCE_AUTOSYNC_NGN / LOW_BALANCE_PAYBETA_NGN), falling back to LOW_BALANCE_NGN.
    const wallet = async (p: BillsProviderName, cur: string, low: number) => {
      const walletProvider = providerLabel(p);
      try {
        if (p === "plugng" && cur === "NGN") {
          const rep = await plugngBalanceReport();
          const note = rep.live ? null : `Last known balance from ${new Date(rep.updatedAt ?? 0).toLocaleString("en-GB", { timeZone: "Europe/London" })}. Live read failed.`;
          return { provider: walletProvider, currency: cur, balance: rep.balance, low, ok: rep.balance >= low, error: null as string | null, note };
        }
        const balance = await balanceOf(p, cur);
        return { provider: walletProvider, currency: cur, balance, low, ok: balance >= low, error: null as string | null, note: null as string | null };
      } catch (e: any) {
        return { provider: walletProvider, currency: cur, balance: null as number | null, low, ok: false, error: String(e?.message ?? e).slice(0, 120), note: null as string | null };
      }
    };
    const defaultLow = Number(process.env.LOW_BALANCE_NGN ?? "100000");
    const providers: BillsProviderName[] = [activeProvider()];
    for (const extra of ["smeplug", "autosync", "paybeta", "quicklysim", "legitdataway", "plugng"] as BillsProviderName[]) if (!providers.includes(extra)) providers.push(extra);
    const lowFor = (p: BillsProviderName) => {
      const own = p === "smeplug" ? process.env.LOW_BALANCE_SMEPLUG_NGN : p === "autosync" ? process.env.LOW_BALANCE_AUTOSYNC_NGN : p === "paybeta" ? process.env.LOW_BALANCE_PAYBETA_NGN : p === "quicklysim" ? process.env.LOW_BALANCE_QUICKLYSIM_NGN : p === "plugng" ? process.env.LOW_BALANCE_PLUGNG_NGN : undefined;
      return Number(own ?? defaultLow);
    };
    const wallets: Awaited<ReturnType<typeof wallet>>[] = [];
    for (const p of providers) wallets.push(await wallet(p, "NGN", lowFor(p)));
    if (process.env.NEXT_PUBLIC_GH_ENABLED === "1") {
      wallets.push(await wallet(activeProvider(), "GHS", Number(process.env.LOW_BALANCE_GHS ?? "500")));
    }

    // Config health — booleans only, never values.
    const flwKey = process.env.FLW_SECRET_KEY ?? "";
    const provider = activeProvider();
    const health = {
      bills_provider: provider,
      // Status of the ACTIVE bills provider: missing | test | live
      bills: !billsConfigured() ? "missing" : billsTestMode() ? "test" : "live",
      vtpass_phone: !!(process.env.VTPASS_DEFAULT_PHONE ?? "").trim(),
      flutterwave: flwKey ? (flwKey.startsWith("FLWSECK_TEST") ? "test" : "live") : "missing",
      ngn_pay_provider: ngnPayProvider(),
      flw_pay_hash: !!(process.env.FLW_SECRET_HASH ?? "").trim(),
      paystack: process.env.PAYSTACK_SECRET_KEY ? (paystackIsTestMode() ? "test" : "live") : "missing",
      stripe: process.env.STRIPE_SECRET_KEY ? "set" : "missing",
      resend: process.env.RESEND_API_KEY ? "set" : "missing",
      cron_secret: !!process.env.CRON_SECRET,
      admin_secret: !!process.env.ADMIN_SECRET,
      app_url: process.env.NEXT_PUBLIC_APP_URL ?? null,
      ngn_pay_enabled: process.env.NEXT_PUBLIC_NGN_PAY_ENABLED === "1",
      uk_pay_enabled: process.env.NEXT_PUBLIC_UK_PAY_ENABLED === "1",
      gh_enabled: process.env.NEXT_PUBLIC_GH_ENABLED === "1",
      fee: ngnFeeSettings(), // electricity settings; airtime and TV have their own
      // Which provider each product is routed to (names only). Blank means the default provider.
      bills_routing: {
        airtime: (process.env.BILLS_PROVIDER_AIRTIME ?? "").trim().toLowerCase() || `default (${provider})`,
        electricity: (process.env.BILLS_PROVIDER_ELECTRICITY ?? "").trim().toLowerCase() || `default (${provider})`,
        tv: (process.env.BILLS_PROVIDER_TV ?? "").trim().toLowerCase() || `default (${provider})`,
      },
      plugng: process.env.PLUGNG_API_KEY ? "set" : "missing",
    };

    return NextResponse.json({
      generated_at: new Date().toISOString(),
      today: windowStats(1),
      week: windowStats(7),
      month: windowStats(30),
      statusCounts,
      series,
      topBillers,
      attention,
      recentFailures,
      wallets,
      health,
    });
  } catch (e: any) {
    console.error("[admin] stats failed", e);
    return NextResponse.json({ error: "Failed to load stats" }, { status: 500 });
  }
}
