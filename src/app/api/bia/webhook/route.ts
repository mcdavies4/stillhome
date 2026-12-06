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

  // BIA's own fee is passed on to the customer: credit BIA's netAmount, then take Nolgic's deposit fee.
  // The deposit fee threshold uses the gross amount the customer paid.
  const netRaw = Number(d.netAmount);
  const net = Number.isInteger(netRaw) && netRaw > 0 && netRaw <= amount ? netRaw : amount;
  const dep = applyDepositFee(amount);
  const credit = net - dep.fee;
  if (credit <= 0) {
    await alertFounder("⚠️ BIA transfer too small to credit", `Ref ${txRef}: gross ₦${amount}, net ₦${net}.`);
    return NextResponse.json({ received: true, note: "nothing left to credit after fees" });
  }
  // Credited once per BIA reference, even if BIA retries the webhook.
  const outcome = await creditWallet(w.email, credit, `bia-${txRef}`, [amount - net ? `BIA fee ₦${amount - net}` : null, dep.fee ? `deposit fee ₦${dep.fee}` : null].filter(Boolean).length ? `bank transfer (${[amount - net ? `BIA fee ₦${amount - net}` : null, dep.fee ? `deposit fee ₦${dep.fee}` : null].filter(Boolean).join(", ")})` : "bank transfer");
  return NextResponse.json({ received: true, outcome });
}
