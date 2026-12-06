import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { alertFounder } from "@/lib/alerts";
import { creditWallet } from "@/lib/wallet-ledger";
import { verifyBiaSignature } from "@/lib/bia-wallet";
import { applyDepositFee } from "@/lib/deposit-fee";

export const dynamic = "force-dynamic";

// BIA CONNECT webhook: money sent to a customer's virtual account arrives as collection.successful.
// Verified with HMAC-SHA256 over the raw body (X-Bia-Signature), then credited once per BIA transaction reference.
// Only active when WALLET_PROVIDER=bia, so it does nothing while wallets are off.
export async function POST(req: Request) {
  if ((process.env.WALLET_PROVIDER ?? "").trim() !== "bia") {
    return NextResponse.json({ received: true, note: "bia wallets are off" });
  }

  const raw = await req.text();
  const ok = await verifyBiaSignature(raw, req.headers.get("x-bia-signature"));
  if (!ok) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  let event: any;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: "Bad body" }, { status: 400 }); }
  if (event?.event !== "collection.successful") return NextResponse.json({ received: true });

  const d = event?.data ?? {};
  const accountNumber = String(d.accountNumber ?? "");
  const amount = Number(d.amount);
  const txRef = String(d.transactionReference ?? "");
  if (!accountNumber || !txRef || !Number.isInteger(amount) || amount <= 0) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const { data: w } = await supabaseAdmin()
    .from("account_wallets")
    .select("email")
    .eq("account_number", accountNumber)
    .maybeSingle();
  if (!w?.email) {
    await alertFounder("⚠️ BIA transfer to unknown wallet", `Account ${accountNumber}, ref ${txRef}: ₦${amount}.`);
    return NextResponse.json({ received: true, note: "no wallet for this account" });
  }

  // Credited once per BIA reference, even if BIA retries the webhook.
  const dep = applyDepositFee(amount);
  const outcome = await creditWallet(w.email, dep.credit, `bia-${txRef}`, dep.note);
  return NextResponse.json({ received: true, outcome });
}
