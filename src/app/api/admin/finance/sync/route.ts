// POST /api/admin/finance/sync {from,to} — fills in the two real-money columns on delivered orders in the period:
//   commission_ngn      snapshot of the commission at the rates in Settings (so changing a rate later doesn't rewrite history)
//   processor_fee_ngn   what the card processor actually charged: Paystack's own record of the payment (fees), or Flutterwave's (app_fee) for older orders
// Touches nothing about payments or delivery. Up to 40 lookups per click; press again if "remaining" is above 0.
import { NextResponse } from "next/server";
import { adminGate } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { flwBase, flwExtraHeaders } from "@/lib/flutterwave";
import { verifyTransaction } from "@/lib/paystack";
import { bulkPsRef } from "@/lib/bulk";
import { isSmeReference, smeDebitedNgn } from "@/lib/smeplug";
import { dayAfterIso, dayStartIso, estimateCommission, loadSettings, logAudit, periodFrom, productOf } from "@/lib/finance";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function flwFee(id: string): Promise<number | null> {
  const key = (process.env.FLW_SECRET_KEY ?? "").trim();
  if (!key || !/^\d+$/.test(id)) return null;
  try {
    const res = await fetch(`${flwBase()}/transactions/${id}/verify`, { cache: "no-store", headers: { Authorization: `Bearer ${key}`, ...flwExtraHeaders() } });
    const b: any = await res.json().catch(() => null);
    if (!res.ok || String(b?.data?.status ?? "").toLowerCase() !== "successful") return null;
    const fee = Number(b?.data?.app_fee);
    return Number.isFinite(fee) && fee >= 0 ? fee : null;
  } catch { return null; }
}

export async function POST(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  let body: any = {};
  try { body = await req.json(); } catch { /* defaults */ }
  const u = new URL("http://x/?" + new URLSearchParams({ from: String(body?.from ?? ""), to: String(body?.to ?? "") }));
  const { from, to } = periodFrom(u);
  const db = supabaseAdmin();
  const { settings } = await loadSettings();
  const now = new Date().toISOString();

  const { data: orders, error } = await db.from("orders")
    .select("id,biller_code,item_code,biller_name,amount_ngn,service_fee_local,flw_pay_id,flw_reference,payment_provider,paystack_reference,commission_ngn,processor_fee_ngn,is_test")
    .eq("status", "fulfilled").gte("created_at", dayStartIso(from)).lt("created_at", dayAfterIso(to)).limit(1000);
  if (error) return NextResponse.json({ error: "Couldn't read orders. Has migration 0020 been run in Supabase?" }, { status: 500 });

  let commissionSet = 0;
  for (const o of (orders ?? []) as any[]) {
    // The vend reference (flw_reference) says which bills provider delivered the order.
    const isSme = typeof o.flw_reference === "string" && isSmeReference(o.flw_reference);
    if (o.commission_ngn != null && !isSme) continue;
    let c: number | null = null;
    if (isSme) {
      // Exact: bill value minus what SMEPlug debited from our wallet. Overwrites any earlier estimate.
      const debited = await smeDebitedNgn(o.flw_reference);
      if (debited != null) c = Math.round((Number(o.amount_ngn) || 0) - debited);
    }
    if (c == null) {
      if (o.commission_ngn != null) continue; // keep an estimate already stored for non-SMEPlug or unconfirmed orders
      c = estimateCommission(settings, productOf(o), Number(o.amount_ngn) || 0, o.biller_code);
    }
    const { error: e } = await db.from("orders").update({ commission_ngn: c, econ_at: now }).eq("id", o.id);
    if (!e) commissionSet++;
  }

  const todo = ((orders ?? []) as any[]).filter((o) => o.processor_fee_ngn == null && o.flw_pay_id && !o.is_test);
  const batch = todo.slice(0, 40);
  let feesFetched = 0;
  for (let i = 0; i < batch.length; i += 4) {
    await Promise.all(batch.slice(i, i + 4).map(async (o) => {
      const fee = await flwFee(String(o.flw_pay_id));
      if (fee == null) return;
      const { error: e } = await db.from("orders").update({ processor_fee_ngn: fee, econ_at: now }).eq("id", o.id);
      if (!e) feesFetched++;
    }));
  }

  // Paystack orders: Paystack's own record of the fee for each payment (kobo, converted to naira).
  const psTodo = ((orders ?? []) as any[]).filter((o) => o.processor_fee_ngn == null && o.payment_provider === "paystack" && o.paystack_reference && !o.is_test);
  const psBatch = psTodo.slice(0, 40);
  for (let i = 0; i < psBatch.length; i += 4) {
    await Promise.all(psBatch.slice(i, i + 4).map(async (o) => {
      try {
        const tx = await verifyTransaction(String(o.paystack_reference));
        if (!(tx.feeKobo > 0)) return;
        const { error: e } = await db.from("orders").update({ processor_fee_ngn: tx.feeKobo / 100, econ_at: now }).eq("id", o.id);
        if (!e) feesFetched++;
      } catch (e: any) {
        console.error("[finance] paystack fee lookup failed", o.id, e?.message ?? e);
      }
    }));
  }
  const psRemaining = Math.max(0, psTodo.length - psBatch.length);

  // Bulk batches: the processor fee for each settled batch. Flutterwave batches use Flutterwave's app_fee;
  // Paystack batches use Paystack's own fee record for the batch reference. Commission is already exact from Paybeta's wallet debit.
  let bulkFetched = 0; let bulkRemaining = 0;
  try {
    const { data: bulk } = await db.from("bulk_orders").select("id,flw_pay_id,payment_provider,processor_fee_ngn,is_test").eq("status", "settled")
      .gte("created_at", dayStartIso(from)).lt("created_at", dayAfterIso(to)).limit(200);
    const pending = ((bulk ?? []) as any[]).filter((b) => b.processor_fee_ngn == null && (b.flw_pay_id || b.payment_provider === "paystack") && !b.is_test);
    const room = Math.max(0, 40 - batch.length - psBatch.length);
    const slice = pending.slice(0, room);
    for (const b of slice) {
      let fee: number | null = null;
      if (b.payment_provider === "paystack") {
        try {
          const tx = await verifyTransaction(bulkPsRef(b.id));
          fee = tx.feeKobo > 0 ? tx.feeKobo / 100 : null;
        } catch (e: any) {
          console.error("[finance] paystack bulk fee lookup failed", b.id, e?.message ?? e);
        }
      } else {
        fee = await flwFee(String(b.flw_pay_id));
      }
      if (fee == null) continue;
      const { error: e } = await db.from("bulk_orders").update({ processor_fee_ngn: fee, econ_at: now }).eq("id", b.id);
      if (!e) bulkFetched++;
    }
    bulkRemaining = Math.max(0, pending.length - slice.length);
  } catch { /* bulk tables not present */ }

  const remaining = Math.max(0, todo.length - batch.length) + psRemaining + bulkRemaining;
  await logAudit(req, "finance.sync", `${from}..${to}`, { commissionSet, feesFetched, bulkFetched, remaining });
  return NextResponse.json({ commissionSet, feesFetched: feesFetched + bulkFetched, remaining, checked: (orders ?? []).length });
}
