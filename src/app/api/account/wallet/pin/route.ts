import { NextResponse } from "next/server";
import { accountsEnabled, sessionEmail, sameOrigin } from "@/lib/account";
import { getWallet } from "@/lib/wallet";
import { walletBalance } from "@/lib/wallet-ledger";
import { hasWalletPin, setWalletPin, isValidPin } from "@/lib/wallet-pin";

export const dynamic = "force-dynamic";

// GET: whether the signed-in customer has set a wallet PIN yet.
export async function GET(req: Request) {
  if (!accountsEnabled()) return NextResponse.json({ error: "Accounts aren't switched on yet." }, { status: 503 });
  const email = sessionEmail(req);
  if (!email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({ has_pin: await hasWalletPin(email) });
}

// POST: set the 4-digit PIN. Changing an existing PIN needs currentPin.
// Body: { pin: "1234", currentPin?: "0000" }
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!accountsEnabled()) return NextResponse.json({ error: "Accounts aren't switched on yet." }, { status: 503 });
  const email = sessionEmail(req);
  if (!email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  // A customer with money in their balance (a refund or extra from a bank transfer) can set a PIN to spend it,
  // even if they never opened a wallet account number.
  if (!(await getWallet(email)) && (await walletBalance(email).catch(() => 0)) <= 0) {
    return NextResponse.json({ error: "Open your wallet first." }, { status: 400 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const pin = String(body?.pin ?? "");
  const currentPin = body?.currentPin == null ? undefined : String(body.currentPin);
  if (!isValidPin(pin)) return NextResponse.json({ error: "Your PIN is 4 digits." }, { status: 400 });
  if (currentPin !== undefined && !isValidPin(currentPin)) return NextResponse.json({ error: "Enter your current 4-digit PIN." }, { status: 400 });

  const r = await setWalletPin(email, pin, currentPin);
  if (r === "set") return NextResponse.json({ ok: true });
  if (r === "locked") return NextResponse.json({ error: "Too many wrong PINs. Try again in 15 minutes." }, { status: 429 });
  return NextResponse.json({ error: "That current PIN isn't right." }, { status: 400 });
}
