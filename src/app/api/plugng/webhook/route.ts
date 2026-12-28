import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { alertFounder } from "@/lib/alerts";
import { plugngStatus } from "@/lib/plugng-bills";
import { sendReceiptEmail } from "@/lib/email";

// Plug.ng transaction webhook. The body is NOT trusted for the outcome. We only look for our own
// PLG reference in it (PLG + 32 hex characters, as plugngReference builds it), then ask Plug's
// Transaction Status endpoint with our own API key and act on that answer.
//
// Dashboard setup (Plug.ng -> Settings -> Business API -> Webhook URL):
//   https://www.nolgic.com/api/plugng/webhook      (www host: webhooks do not follow redirects)
//
// Effect (only for orders waiting in needs_review, through an atomic status flip):
//   success with a token -> mark fulfilled, store the token, send the token email
//   failed               -> alert the founder only; refunds stay manual here
// Pending or unknown answers change nothing. A repeated webhook can never deliver twice.

export const dynamic = "force-dynamic";

const PLG_REF = /PLG[0-9a-f]{32}/i;

export async function POST(req: Request) {
  const raw = await req.text();
  const match = PLG_REF.exec(raw);
  if (!match) return NextResponse.json({ received: true, note: "no Nolgic reference" });
  const ref = "PLG" + match[0].slice(3).toLowerCase(); // plugngReference builds lowercase hex

  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("*").eq("flw_reference", ref).maybeSingle();
  if (!order) return NextResponse.json({ received: true, note: "no matching order" });
  if (order.status !== "needs_review") return NextResponse.json({ received: true, note: `order is ${order.status}` });

  // Authoritative answer from Plug's status endpoint, never from the webhook body.
  let answer;
  try {
    answer = await plugngStatus(order.flw_reference);
  } catch (e: any) {
    console.error("[plugng-webhook] status check failed", e?.message);
    return NextResponse.json({ error: "Status check failed" }, { status: 500 }); // Plug will retry
  }

  if (answer.state === "success" && answer.token) {
    const { data: done } = await db
      .from("orders")
      .update({ status: "fulfilled", flw_token: answer.token, error: null })
      .eq("id", order.id)
      .eq("status", "needs_review")
      .select("*")
      .maybeSingle();
    if (!done) return NextResponse.json({ received: true, note: "already handled" });
    try {
      if (done.email) await sendReceiptEmail(done as any, { tokenFollowUp: true });
    } catch (e) {
      console.error("[plugng-webhook] token email failed", e);
    }
    await alertFounder("Plug.ng token arrived for a held order", `Order ${order.id} was in review; Plug now reports a token, so it is fulfilled.`);
    return NextResponse.json({ received: true, state: "success", order: "fulfilled" });
  }

  if (answer.state === "failed") {
    await alertFounder(
      "Plug.ng reports a held order failed — check it",
      `Order ${order.id} (${order.biller_name} ₦${Number(order.amount_ngn).toLocaleString()}) is in review. Plug says: ${answer.detail}. Refund it by hand if the sale did not go through.`
    );
    return NextResponse.json({ received: true, state: "failed", order: "unchanged" });
  }

  return NextResponse.json({ received: true, state: answer.state });
}
