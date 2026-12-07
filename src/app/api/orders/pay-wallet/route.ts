import { NextResponse } from "next/server";
import { sameOrigin, sessionEmail } from "@/lib/account";
import { verifyWalletPin } from "@/lib/wallet-pin";
import { payOrderFromWallet } from "@/lib/wallet-pay";
import { WalletError } from "@/lib/wallet-ledger";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// POST { id, pin }: pays one open naira order from the signed-in customer's wallet.
// Needs the signed-in session AND the 4-digit wallet PIN, and the order must belong to that email.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  const email = sessionEmail(req);
  if (!email) return NextResponse.json({ error: "Sign in to pay from your wallet." }, { status: 401 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const pin = String(body?.pin ?? "");
  if (!id || id.length > 64 || !/^[0-9a-f-]+$/i.test(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  if (!/^\d{4}$/.test(pin)) return NextResponse.json({ error: "Your PIN is 4 digits." }, { status: 400 });

  const rl = await rateLimit(req, "order-wallet-pay", 10, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a while." }, { status: 429 });

  const db = supabaseAdmin();
  const { data: o } = await db
    .from("orders")
    .select("id,status,email,amount_ngn,service_fee_local,currency")
    .eq("id", id)
    .maybeSingle();
  if (!o || o.status !== "pending_payment" || String(o.email).toLowerCase() !== email.toLowerCase()) {
    return NextResponse.json({ error: "We can't find an open order for you with that number." }, { status: 404 });
  }
  if ((o.currency ?? "NGN") !== "NGN") return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const v = await verifyWalletPin(email, pin);
  if (v === "not_set") return NextResponse.json({ error: "Set your 4-digit wallet PIN first." }, { status: 400 });
  if (v === "locked") return NextResponse.json({ error: "Too many wrong PINs. Try again in 15 minutes." }, { status: 429 });
  if (v !== "ok") return NextResponse.json({ error: "That PIN isn't right." }, { status: 401 });

  const total = Number(o.amount_ngn) + Number(o.service_fee_local ?? 0);
  try {
    await payOrderFromWallet(o.id, email, total);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    if (e instanceof WalletError) {
      return NextResponse.json({ error: "Your wallet doesn't have enough for this order. Top up and try again." }, { status: 402 });
    }
    console.error("[order] wallet pay failed", o.id, e?.message ?? e);
    return NextResponse.json({ error: "Something went wrong. Nothing was charged. Please try again." }, { status: 500 });
  }
}
