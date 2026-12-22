// Paygrid (₦ bank transfer) webhook.
//
// Paygrid dashboard -> Developers:
//   Webhook URL   https://www.nolgic.com/api/paygrid/webhook     (www host: webhooks do not follow redirects)
//   Signing secret -> put it in the host env as PAYGRID_WEBHOOK_SECRET
//
// The webhook is only a nudge. The payment is re-checked against Paygrid's API before anything is vended
// (lib/paygrid-process.ts), and the order page does the same check if this webhook never arrives.
// Non-2xx makes Paygrid retry; we only return one when the check itself failed (network / 5xx).

import { NextResponse } from "next/server";
import { orderIdFromPaygridRef, paygridVerifyWebhook } from "@/lib/paygrid";
import { confirmPaygridPayment } from "@/lib/paygrid-process";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ORDER_EVENTS = new Set(["order.paid", "order.partial", "transaction.received"]);

export async function POST(req: Request) {
  const raw = await req.text();
  if (!paygridVerifyWebhook(raw, req.headers.get("x-paygrid-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: { event?: string; data?: { reference?: string } } | null = null;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }

  const event = String(payload?.event ?? "");
  if (event === "test.ping") return NextResponse.json({ ok: true, test: true });
  if (!ORDER_EVENTS.has(event)) return NextResponse.json({ ok: true, ignored: event });

  const orderId = orderIdFromPaygridRef(String(payload?.data?.reference ?? ""));
  if (!orderId) return NextResponse.json({ ok: true, ignored: "not a Nolgic order" });

  try {
    const r = await confirmPaygridPayment(orderId);
    console.log(`[paygrid-webhook] ${event} order ${orderId}: ${r.state}${r.outcome ? ` / ${r.outcome}` : ""}`);
    return NextResponse.json({ ok: true, state: r.state });
  } catch (e) {
    console.error("[paygrid-webhook] confirm failed", (e as Error)?.message ?? e);
    return NextResponse.json({ error: "Check failed, retry" }, { status: 500 });
  }
}
