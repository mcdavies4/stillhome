import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { activateFromWebhook } from "@/lib/recurring";
import { alertFounder } from "@/lib/alerts";
import { paystackReferenceFor, verifyWebhookSignature } from "@/lib/paystack";
import { paidMatches } from "@/lib/paystack-amount";
import { confirmPaystackPayment } from "@/lib/paystack-process";
import { bulkIdFromPsRef, confirmBulkPayment } from "@/lib/bulk";
import { confirmPayRequest } from "@/lib/payforme";
import { parsePfmRef } from "@/lib/payforme-shared";
import { creditWallet, topupAmountFromRef } from "@/lib/wallet-ledger";
import { verifyTransaction } from "@/lib/paystack";
import { applyDepositFee } from "@/lib/deposit-fee";

// Paystack (₦) payment pipeline — the naira twin of /api/stripe/webhook.
//   charge.success
//     -> verify signature, then re-verify the payment with Paystack's API (reference, amount, currency)
//     -> atomically claim pending_payment -> paid
//     -> vend through the active bills provider (shared pipeline), refund through Paystack on confirmed failure
//   Bulk airtime batches (reference NLGPB-<id>) and Pay for Me payments (NLGP-...) are routed to their own handlers.
//
// Dashboard setup (Nolgic business, NOT Odogwu's):
//   Settings -> API Keys & Webhooks -> Webhook URL = https://www.nolgic.com/api/paystack/webhook
//   (use the www host: webhooks do not follow redirects)
//
// After a valid signature we always answer 200, otherwise Paystack keeps retrying.

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  if (event?.event !== "charge.success") return NextResponse.json({ received: true });

  const data = event.data ?? {};
  const orderId: string | undefined = data.metadata?.order_id;
  const reference: string = String(data.reference ?? "");

  // Bank transfer into a customer's Dedicated Virtual Account (their Nolgic wallet). Credited once per Paystack reference.
  if (data.authorization?.channel === "dedicated_nuban") {
    try {
      const tx = await verifyTransaction(reference);
      const email = tx.customerEmail;
      if (tx.status !== "success" || tx.currency !== "NGN" || !email) {
        return NextResponse.json({ received: true, note: "transfer not credited" });
      }
      const { data: w } = await supabaseAdmin().from("account_wallets").select("email").eq("email", email).maybeSingle();
      if (!w) {
        await alertFounder("⚠️ Transfer to unknown wallet", `Reference ${reference}: ${tx.amountKobo / 100} NGN from ${email}.`);
        return NextResponse.json({ received: true, note: "no wallet for this customer" });
      }
      const dep = applyDepositFee(tx.amountKobo / 100);
      const r = await creditWallet(email, dep.credit, `pstk-dva-${reference}`, dep.note);
      return NextResponse.json({ received: true, wallet: true, outcome: r });
    } catch (e: any) {
      console.error("[paystack-webhook] wallet transfer failed", e?.message ?? e);
      return NextResponse.json({ error: "Verification failed, retry" }, { status: 500 });
    }
  }

  // Card top-up of a Nolgic wallet (reference WAL-<naira>-<uuid>). Credited once, keyed by the Paystack reference.
  const topupNgn = topupAmountFromRef(reference);
  if (topupNgn) {
    try {
      const tx = await verifyTransaction(reference);
      if (tx.status !== "success" || tx.currency !== "NGN" || !paidMatches(tx.amountKobo / 100, topupNgn, tx.feeKobo / 100) || !tx.customerEmail) {
        await alertFounder("⚠️ Wallet top-up not credited", `Reference ${reference}: status ${tx.status}, ${tx.amountKobo} ${tx.currency}, expected ${topupNgn * 100} kobo NGN.`);
        return NextResponse.json({ received: true, note: "top-up mismatch" });
      }
      const r = await creditWallet(tx.customerEmail, topupNgn, `pstk-${reference}`, "card top-up");
      return NextResponse.json({ received: true, wallet: true, outcome: r });
    } catch (e: any) {
      console.error("[paystack-webhook] wallet top-up failed", e?.message ?? e);
      return NextResponse.json({ error: "Verification failed, retry" }, { status: 500 });
    }
  }

  // "Pay for Me" payments carry their own reference (NLGP-<request id>-<attempt>). One payment, several items.
  const pfm = parsePfmRef(reference);
  if (pfm && pfm.rail === "paystack") {
    try {
      const r = await confirmPayRequest(pfm.requestId, { ref: reference });
      return NextResponse.json({ received: true, payForMe: true, state: r.state });
    } catch (e: any) {
      console.error("[paystack-webhook] pay-for-me verification failed", e?.message ?? e);
      return NextResponse.json({ error: "Verification failed, retry" }, { status: 500 });
    }
  }
  // Bulk airtime: one payment, many numbers (reference NLGPB-<batch id>).
  const bulkId = bulkIdFromPsRef(reference);
  if (bulkId) {
    try {
      const r = await confirmBulkPayment(bulkId);
      return NextResponse.json({ received: true, bulk: true, state: r.state });
    } catch (e: any) {
      console.error("[paystack-webhook] bulk verification failed", e?.message ?? e);
      return NextResponse.json({ error: "Verification failed, retry" }, { status: 500 });
    }
  }
  if (!orderId) return NextResponse.json({ received: true, note: "no order_id (not a Nolgic payment)" });

  const db = supabaseAdmin();
  const { data: existing } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!existing) return NextResponse.json({ received: true, note: "unknown order" });

  if (existing.payment_provider !== "paystack" || reference !== paystackReferenceFor(orderId)) {
    await alertFounder(
      "⚠️ Paystack webhook mismatch",
      `Order ${orderId}: provider=${existing.payment_provider}, reference=${reference}. Not processed.`
    );
    return NextResponse.json({ received: true, note: "mismatch" });
  }

  // Monthly repeat: the first payment carries the plan id. Activation is non-fatal and only happens when the card is reusable.
  const repeatPlanId: string | undefined = data.metadata?.recurring_plan_id;
  if (repeatPlanId) await activateFromWebhook(repeatPlanId, data);

  // The webhook is only a nudge: the payment is re-verified with Paystack's own API before anything is vended
  // (amount, currency, reference), and the order page runs the same check if this webhook never arrives.
  try {
    const r = await confirmPaystackPayment(orderId);
    return NextResponse.json({ received: true, state: r.state, result: r.outcome });
  } catch (e: any) {
    console.error("[paystack-webhook] verification failed", e?.message ?? e);
    return NextResponse.json({ error: "Verification failed, retry" }, { status: 500 });
  }
}
