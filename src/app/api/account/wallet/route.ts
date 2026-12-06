import { NextResponse } from "next/server";
import { accountsEnabled, sessionEmail, sameOrigin } from "@/lib/account";
import { createWallet, getWallet } from "@/lib/wallet";
import { walletBalance } from "@/lib/wallet-ledger";
import { rateLimit } from "@/lib/ratelimit";
import { FlwError } from "@/lib/flutterwave";

export const dynamic = "force-dynamic";

// GET: the signed-in customer's wallet, if they have one.
export async function GET(req: Request) {
  if (!accountsEnabled()) return NextResponse.json({ error: "Accounts aren't switched on yet." }, { status: 503 });
  const email = sessionEmail(req);
  if (!email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const w = await getWallet(email);
  let balance: number | null = null;
  try { balance = await walletBalance(email); } catch { balance = null; }
  return NextResponse.json({
    wallet: w ? { account_number: w.account_number, bank_name: w.bank_name, account_name: w.account_name ?? null } : null,
    name: w?.account_name ?? null,
    balance,
  });
}

// POST: open the wallet at sign-up. Body: { name, phone, bvn } or { name, phone, nin }.
// The BVN or NIN goes straight to Flutterwave and is not stored here.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!accountsEnabled()) return NextResponse.json({ error: "Accounts aren't switched on yet." }, { status: 503 });
  const email = sessionEmail(req);
  if (!email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const name = String(body?.name ?? "").trim();
  const phone = String(body?.phone ?? "").replace(/\s/g, "");
  const bvn = String(body?.bvn ?? "").replace(/\s/g, "");
  const nin = String(body?.nin ?? "").replace(/\s/g, "");

  if (name.length < 3 || name.length > 100) return NextResponse.json({ error: "Enter your full name, as on your BVN or NIN." }, { status: 400 });
  if (!/^(\+?234|0)\d{10}$/.test(phone)) return NextResponse.json({ error: "Enter a valid Nigerian phone number." }, { status: 400 });
  if (!/^\d{11}$/.test(bvn) && !/^\d{11}$/.test(nin)) return NextResponse.json({ error: "Enter your 11-digit BVN or NIN." }, { status: 400 });

  // Paystack wallets are validated with a BVN only.
  if ((process.env.WALLET_PROVIDER ?? "").trim() === "paystack" && !/^\d{11}$/.test(bvn)) {
    return NextResponse.json({ error: "Enter your 11-digit BVN to open a wallet." }, { status: 400 });
  }

  const rl = await rateLimit(req, "wallet-open", 5, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a while." }, { status: 429 });

  try {
    const w = await createWallet({ email, name, phone, bvn: bvn || undefined, nin: nin || undefined });
    return NextResponse.json({ wallet: { account_number: w.account_number, bank_name: w.bank_name } });
  } catch (e) {
    if (e instanceof FlwError) {
      return NextResponse.json({ error: "We couldn't open your wallet. Check your details and try again." }, { status: 422 });
    }
    console.error("[wallet] open failed:", (e as Error).message);
    return NextResponse.json({ error: "We couldn't open your wallet right now. Please try again shortly." }, { status: 500 });
  }
}
