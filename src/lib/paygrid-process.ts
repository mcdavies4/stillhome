// src/lib/paygrid-process.ts
// Turns a Paygrid bank transfer into a vend. Called from the webhook AND from the order-status poll, so a missed
// webhook can never leave a paid customer waiting (same design as paystack-process.ts).
//
// The webhook is only a nudge. Everything is decided by Paygrid's own order record:
//   reference == this order's, mode matches our key, amount asked == our total, status paid or overpaid.
// Then the order is claimed atomically (pending_payment -> paid) and handed to the shared vend pipeline.
//
// Money rules (a transfer can't be pulled back automatically, so the customer's Nolgic wallet is the refund rail):
//   - vend fails for sure        -> the full amount goes to the customer's Nolgic wallet at once
//   - customer sent too much     -> bill is delivered, the extra goes to their wallet
//   - sent too little and didn't finish within PAYGRID_SHORT_CUTOFF_MIN (default 120) of placing the order
//                                -> what they sent goes to their wallet, nothing is vended

import { supabaseAdmin } from "@/lib/supabase";
import { alertFounder } from "@/lib/alerts";
import { billsTestMode } from "@/lib/bills";
import { fulfilClaimedOrder, type ClaimedOrder } from "@/lib/fulfil-order";
import { sendNgnReceiptEmail } from "@/lib/receipt-ngn";
import { creditWallet } from "@/lib/wallet-ledger";
import { orderTotalNgn } from "@/lib/paygrid-flag";
import { getPaygridOrder, paygridIsTestMode, paygridNotFound, paygridReferenceFor, type PaygridOrder } from "@/lib/paygrid";

export type PgConfirmState = "processed" | "unpaid" | "already" | "mismatch" | "skipped";
export interface PgConfirmResult { state: PgConfirmState; outcome?: string; note?: string }

// The order may be marked expired by Nolgic's sweep while the transfer is on its way; the money is real, so it still counts.
const CLAIMABLE = ["pending_payment", "expired"] as const;

const cutoffMin = () => Math.max(30, Number(process.env.PAYGRID_SHORT_CUTOFF_MIN ?? 120) || 120);

const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString("en-NG")}`;

export async function confirmPaygridPayment(orderId: string): Promise<PgConfirmResult> {
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order || order.payment_provider !== "paygrid") return { state: "skipped", note: "not a Paygrid order" };
  if (!(CLAIMABLE as readonly string[]).includes(order.status)) return { state: "already", note: order.status };

  const ref = paygridReferenceFor(order.id);
  let pg: PaygridOrder;
  try {
    pg = await getPaygridOrder(ref);
  } catch (e) {
    if (paygridNotFound(e)) return { state: "unpaid", note: "no Paygrid order yet" };
    throw e; // network / 5xx: let the caller retry
  }

  const expectedKobo = Math.round(orderTotalNgn(order) * 100);
  const wantMode = paygridIsTestMode() ? "test" : "live";
  if (pg.reference !== ref || pg.mode !== wantMode || Number(pg.amount_kobo) !== expectedKobo) {
    await alertFounder(
      "⚠️ Paygrid order mismatch",
      `Order ${order.id}: Paygrid has reference ${pg.reference}, mode ${pg.mode}, amount ${pg.amount_kobo} kobo. ` +
        `Expected ${ref}, ${wantMode}, ${expectedKobo} kobo. Not processed.`
    );
    return { state: "mismatch", note: "order details differ" };
  }

  const received = Number(pg.amount_received_kobo ?? 0);

  // Short payment that was never finished: give back what arrived, vend nothing. (Paygrid keeps a part-paid order
  // open so the customer can send the rest to a fresh account; Nolgic draws the line after the cut-off.)
  const ageMin = (Date.now() - new Date(order.created_at ?? Date.now()).getTime()) / 60_000;
  if (pg.status === "expired" || (pg.status === "partial" && ageMin > cutoffMin())) {
    if (received <= 0) return { state: "unpaid", note: "expired unpaid" };
    const { data: closed } = await db
      .from("orders")
      .update({ status: "expired", paygrid_reference: ref, error: `Short transfer: ${naira(received)} of ${naira(expectedKobo)}. Credited to wallet.` })
      .eq("id", order.id)
      .in("status", [...CLAIMABLE])
      .is("paygrid_reference", null)
      .select("id")
      .maybeSingle();
    if (!closed) return { state: "already", note: "short payment handled" };
    const credit = Math.floor(received / 100);
    if (order.email && credit > 0) await creditWallet(order.email, credit, `pgshort-${order.id}`, "short bank transfer returned");
    await alertFounder(
      "↩️ Short transfer — credited to wallet",
      `Order ${order.id} (${order.biller_name}): customer sent ${naira(received)} of ${naira(expectedKobo)} and didn't finish. ` +
        `${naira(credit * 100)} credited to ${order.email}'s Nolgic wallet. Nothing was vended.`
    );
    return { state: "mismatch", outcome: "credited", note: "short and expired" };
  }

  if (pg.status !== "paid" && pg.status !== "overpaid") return { state: "unpaid", note: pg.status };
  if (received < expectedKobo) return { state: "unpaid", note: "less than the total" }; // belt and braces

  // A Paygrid TEST payment is not real money. With a LIVE bills provider it would spend real float, so refuse
  // unless you've opted in to a supervised end-to-end test (PAYGRID_TEST_ALLOW_LIVE_VEND=1).
  if (paygridIsTestMode() && !billsTestMode() && process.env.PAYGRID_TEST_ALLOW_LIVE_VEND !== "1") {
    await alertFounder(
      "Paygrid TEST payment — not vended",
      `Order ${order.id}: Paygrid is in test mode but the bills provider is live, so nothing was vended. ` +
        `For a supervised end-to-end test set PAYGRID_TEST_ALLOW_LIVE_VEND=1 (it spends real float), then remove it.`
    );
    return { state: "skipped", note: "test payment, live bills" };
  }

  // Claim atomically: only one caller (webhook or poll) gets to flip the order to paid.
  const { data: claimed } = await db
    .from("orders")
    .update({ status: "paid", paygrid_reference: ref })
    .eq("id", order.id)
    .in("status", [...CLAIMABLE])
    .select("*")
    .maybeSingle();
  if (!claimed) return { state: "already", note: "claimed elsewhere" };
  if (order.status === "expired") {
    await alertFounder("Paid after the order expired — processing now", `Order ${order.id}: Paygrid confirms transfer ${ref}. It is being vended now.`);
  }

  // Sent too much: the bill goes through and the extra waits in their wallet.
  const extra = Math.floor((received - expectedKobo) / 100);
  if (extra > 0 && order.email) {
    await creditWallet(order.email, extra, `pgextra-${order.id}`, "extra sent by bank transfer").catch((e) =>
      alertFounder("Paygrid overpayment not credited", `Order ${order.id}: ₦${extra} extra, wallet credit failed: ${(e as Error)?.message}`)
    );
  }

  const totalNgn = expectedKobo / 100;
  const result = await fulfilClaimedOrder(claimed as ClaimedOrder, {
    refund: async () => {
      if (!order.email) throw new Error("No email on the order, so the wallet can't be credited. Refund by bank transfer.");
      await creditWallet(order.email, Math.round(totalNgn), `refund-${order.id}`, "refund for a bill that wasn't delivered");
    },
    sendReceiptEmail: async (o, token) => { await sendNgnReceiptEmail(o as any, token); },
    paymentLabel: `Paygrid transfer ${ref}`,
  });
  return { state: "processed", outcome: result.outcome };
}
