// POST /api/paygrid/transfer-account  { orderId }
// Gives the customer a one-time Paygrid bank account for a pending naira order on the "paygrid" rail.
// Calling it again returns the same account (and how much is still owed after a part payment), so the order page
// can refresh it. The payment is confirmed by /api/paygrid/webhook and by the order-status poll.

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { createPaygridOrder, paygridBalanceAccount, paygridConfigured, paygridIsTestMode } from "@/lib/paygrid";
import { UUID_RE } from "@/lib/security";
import { orderTotalNgn } from "@/lib/paygrid-flag";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!paygridConfigured()) return NextResponse.json({ error: "Bank transfer isn't available yet. Please check back soon." }, { status: 503 });

  const body = (await req.json().catch(() => null)) as null | { orderId?: string };
  const orderId = String(body?.orderId ?? "");
  if (!UUID_RE.test(orderId)) return NextResponse.json({ error: "Invalid order" }, { status: 400 });

  const { data: order } = await supabaseAdmin()
    .from("orders")
    .select("id,email,status,payment_provider,amount_ngn,service_fee_local,transfer_fee_ngn,currency,biller_name")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.payment_provider !== "paygrid" || (order.currency ?? "NGN").toUpperCase() !== "NGN") {
    return NextResponse.json({ error: "This order can't be paid by transfer." }, { status: 400 });
  }
  if (order.status !== "pending_payment") {
    return NextResponse.json({ error: "This order is no longer waiting for payment.", status: order.status }, { status: 409 });
  }
  if (!order.email) return NextResponse.json({ error: "This order has no email address." }, { status: 400 });

  const amountNgn = orderTotalNgn(order);
  if (amountNgn < 100) return NextResponse.json({ error: "Bank transfer starts at ₦100. Please pay another way." }, { status: 400 });

  try {
    let pg = await createPaygridOrder({ orderId: order.id, email: order.email, amountNgn, label: order.biller_name ?? undefined });
    // Part-paid and the account has closed (or is about to): get a fresh account number for the rest.
    const closing = pg.expires_at && new Date(pg.expires_at).getTime() - 60_000 <= Date.now();
    if (pg.status === "partial" && closing) {
      const fresh = await paygridBalanceAccount(pg.reference);
      pg = { ...pg, ...fresh };
    }
    if (!pg.transfer) throw new Error("Paygrid returned no account");
    return NextResponse.json({
      accountNumber: pg.transfer.account_number,
      accountName: pg.transfer.account_name,
      bankName: pg.transfer.bank_name,
      amountNgn,
      receivedNgn: Number(pg.amount_received_kobo ?? 0) / 100,
      stillOwedNgn: Number(pg.balance_kobo ?? 0) / 100,
      status: pg.status,
      expiresAt: pg.expires_at,
      // Test mode only: Paygrid's checkout page has a "simulate transfer" button for trying the whole flow.
      testCheckoutUrl: paygridIsTestMode() ? pg.checkout_url : null,
    });
  } catch (e) {
    console.error("[paygrid-transfer] could not issue account", (e as Error)?.message ?? e);
    return NextResponse.json({ error: "Couldn't create a bank account just now. Please try again." }, { status: 502 });
  }
}
