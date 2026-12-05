// src/lib/tv-reconfirm.ts
// A paid TV renewal whose decoder balance changed before we could buy it is held, not refunded at once.
// The customer chooses: a full refund, or a fresh order at the new amount (they pay again through checkout).
// No money moves without that choice. If they don't choose within HOLD_HOURS, they are refunded in full.
import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { refundTransaction } from "@/lib/paystack";
import { sendMail, shell, button, naira, appUrl } from "@/lib/mailer";
import { alertFounder } from "@/lib/alerts";
import { sendOrderRefundEmail } from "@/lib/order-status-mail";

export const HOLD_HOURS = 24;
const MARK = "BALANCE_CHANGED";

function secret(): string {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return k;
}

/** Opaque token for the choice link. Not personal data, so it is safe in the URL. */
export function choiceToken(orderId: string): string {
  return createHmac("sha256", secret()).update(`tv-choice:${orderId}`).digest("base64url").slice(0, 32);
}

export function tokenOk(orderId: string, token: string | null | undefined): boolean {
  const want = Buffer.from(choiceToken(orderId));
  const got = Buffer.from(String(token ?? ""));
  return want.length === got.length && timingSafeEqual(want, got);
}

function note(quoted: number, current: number): string {
  return `${MARK} quoted=${quoted} current=${current}`;
}

export function parseHold(err: string | null | undefined): { quoted: number; current: number } | null {
  const m = /BALANCE_CHANGED quoted=(\d+) current=(\d+)/.exec(err ?? "");
  return m ? { quoted: Number(m[1]), current: Number(m[2]) } : null;
}

/** Hold a paid renewal and ask the customer what to do. Nothing is bought or refunded here. */
export async function holdForCustomer(order: any, bc: { quoted: number; current: number }): Promise<void> {
  const db = supabaseAdmin();
  await db.from("orders").update({ status: "awaiting_customer", error: note(bc.quoted, bc.current) }).eq("id", order.id);
  await alertFounder(
    "TV renewal held — customer to choose",
    `Order ${order.id} (${order.biller_name}) paid ${naira(bc.quoted)}; decoder now ${naira(bc.current)}. Customer has ${HOLD_HOURS}h to choose, else full refund.`
  );
  if (order.email) {
    const link = `${appUrl()}/tv-choice/${order.id}?t=${choiceToken(order.id)}`;
    await sendMail(order.email, {
      subject: "Your DStv renewal needs a decision",
      html: shell({
        title: "Your renewal needs a decision",
        bodyHtml:
          `<p>Your decoder's balance changed while you were paying, so we haven't bought the renewal.</p>` +
          `<p>It now shows <strong>${naira(bc.current)}</strong>. You paid ${naira(bc.quoted)}.</p>` +
          `<p>Choose within ${HOLD_HOURS} hours: take a full refund, or order again at the new amount.</p>` +
          button(link, "Choose what happens next") +
          `<p>If you don't choose, we'll refund you in full.</p>`,
      }),
      text: `Your decoder's balance changed, so the renewal wasn't bought. It now shows ${naira(bc.current)}; you paid ${naira(bc.quoted)}. Choose within ${HOLD_HOURS} hours: ${link} . If you don't choose, we refund you in full.`,
    });
  }
}

export type Choice = "refund" | "new";

/** Apply the customer's choice (or the timeout). Refunds in full; the order is claimed first so it runs once. */
export async function resolveHold(orderId: string, choice: Choice): Promise<"done" | "not_held" | "refund_failed"> {
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  const hold = parseHold(order?.error);
  if (!order || order.status !== "awaiting_customer" || !hold) return "not_held";

  // Claim: only one caller changes the note for this hold.
  const claimedNote = `${note(hold.quoted, hold.current)} CHOSEN=${choice}`;
  const { data: claimed } = await db
    .from("orders")
    .update({ error: claimedNote })
    .eq("id", orderId)
    .eq("status", "awaiting_customer")
    .eq("error", order.error)
    .select("id")
    .maybeSingle();
  if (!claimed) return "not_held";

  try {
    await refundTransaction(order.paystack_reference);
  } catch (e: any) {
    await db.from("orders").update({ status: "refund_failed", error: `${claimedNote} | REFUND FAILED: ${e?.message}` }).eq("id", orderId);
    await alertFounder("🚨 TV hold refund failed — manual action", `Order ${orderId}: ${e?.message}`);
    return "refund_failed";
  }
  const why = choice === "new" ? "Refunded; customer will order again at the new amount" : "Customer chose a full refund (balance changed)";
  await db.from("orders").update({ status: "failed_refunded", error: why }).eq("id", orderId);
  await sendOrderRefundEmail(order as any);
  return "done";
}

/** Cron: refund any hold the customer has not answered within HOLD_HOURS. */
export async function sweepHolds(): Promise<{ refunded: number }> {
  const cutoff = new Date(Date.now() - HOLD_HOURS * 3600_000).toISOString();
  const { data } = await supabaseAdmin()
    .from("orders")
    .select("id")
    .eq("status", "awaiting_customer")
    .lt("updated_at", cutoff)
    .limit(50);
  let refunded = 0;
  for (const o of data ?? []) {
    if ((await resolveHold(o.id, "refund")) === "done") refunded++;
  }
  return { refunded };
}
