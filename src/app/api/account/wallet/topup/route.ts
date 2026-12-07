import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { accountsEnabled, sessionEmail, sameOrigin } from "@/lib/account";
import { initializeTransaction, paystackConfigured } from "@/lib/paystack";
import { rateLimit } from "@/lib/ratelimit";
import { bankFundingOnly } from "@/lib/wallet-only";

export const dynamic = "force-dynamic";

const MIN_NGN = 500;
const MAX_NGN = 500_000;

// POST { amountNgn }: starts a card payment that tops up the signed-in customer's wallet.
// The balance is credited by the Paystack webhook once Paystack confirms the payment, never from this request.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!accountsEnabled()) return NextResponse.json({ error: "Accounts aren't switched on yet." }, { status: 503 });
  const email = sessionEmail(req);
  if (!email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!paystackConfigured()) return NextResponse.json({ error: "Card top-ups aren't available yet." }, { status: 503 });
  if (bankFundingOnly()) return NextResponse.json({ error: "Fund your wallet by bank transfer to your Nolgic account number." }, { status: 400 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const amount = Math.round(Number(body?.amountNgn));
  if (!Number.isInteger(amount) || amount < MIN_NGN || amount > MAX_NGN) {
    return NextResponse.json({ error: `Top up between ₦${MIN_NGN.toLocaleString()} and ₦${MAX_NGN.toLocaleString()}.` }, { status: 400 });
  }

  const rl = await rateLimit(req, "wallet-topup", 10, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a while." }, { status: 429 });

  const ref = `WAL-${amount}-${randomUUID()}`;
  try {
    const init = await initializeTransaction({
      email,
      amountNgn: amount,
      orderId: ref,
      reference: ref,
      callbackUrl: `${process.env.NEXT_PUBLIC_APP_URL}/account?topup=1`,
      metadata: { wallet_topup: true },
    });
    return NextResponse.json({ url: init.authorizationUrl });
  } catch (e) {
    console.error("[wallet] top-up start failed:", (e as Error).message);
    return NextResponse.json({ error: "Couldn't start the payment. Please try again." }, { status: 500 });
  }
}
