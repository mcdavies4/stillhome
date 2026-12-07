import { NextResponse } from "next/server";
import { sameOrigin, sessionEmail } from "@/lib/account";
import { verifyWalletPin } from "@/lib/wallet-pin";
import { payBulkFromWallet } from "@/lib/bulk";
import { WalletError } from "@/lib/wallet-ledger";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST { id, pin }: pays one open bulk airtime batch from the signed-in customer's wallet.
// Needs the signed-in session AND the 4-digit wallet PIN, and the batch must belong to that email.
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

  const rl = await rateLimit(req, "bulk-wallet-pay", 10, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a while." }, { status: 429 });

  const db = supabaseAdmin();
  const { data: b } = await db
    .from("bulk_orders")
    .select("id,status,email,amount_total,service_fee")
    .eq("id", id)
    .maybeSingle();
  if (!b || b.status !== "pending_payment" || String(b.email).toLowerCase() !== email.toLowerCase()) {
    return NextResponse.json({ error: "We can't find an open batch for you with that number." }, { status: 404 });
  }

  const v = await verifyWalletPin(email, pin);
  if (v === "not_set") return NextResponse.json({ error: "Set your 4-digit wallet PIN first." }, { status: 400 });
  if (v === "locked") return NextResponse.json({ error: "Too many wrong PINs. Try again in 15 minutes." }, { status: 429 });
  if (v !== "ok") return NextResponse.json({ error: "That PIN isn't right." }, { status: 401 });

  const total = Number(b.amount_total) + Number(b.service_fee ?? 0);
  try {
    await payBulkFromWallet(b.id, email, total);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    if (e instanceof WalletError) {
      return NextResponse.json({ error: "Your wallet doesn't have enough for this batch. Top up and try again." }, { status: 402 });
    }
    console.error("[bulk] wallet pay failed", b.id, e?.message ?? e);
    return NextResponse.json({ error: "Something went wrong. Nothing was charged. Please try again." }, { status: 500 });
  }
}
