import { NextResponse } from "next/server";
import { accountsEnabled, sessionEmail, sameOrigin, verifyCode } from "@/lib/account";
import { resetWalletPin, isValidPin } from "@/lib/wallet-pin";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// POST { code, pin }: forgotten wallet PIN. The code is the one emailed by /api/account/request.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!accountsEnabled()) return NextResponse.json({ error: "Accounts aren't switched on yet." }, { status: 503 });
  const email = sessionEmail(req);
  if (!email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const code = String(body?.code ?? "").trim();
  const pin = String(body?.pin ?? "");
  if (!isValidPin(pin)) return NextResponse.json({ error: "Your PIN is 4 digits." }, { status: 400 });

  const rl = await rateLimit(req, "wallet-pin-reset", 5, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a while." }, { status: 429 });

  const v = await verifyCode(email, code);
  if (!v.ok) {
    const msg = v.reason === "expired" ? "That code has expired. Ask for a new one." : v.reason === "locked" ? "Too many wrong codes. Ask for a new one." : "That code isn't right.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  await resetWalletPin(email, pin);
  return NextResponse.json({ ok: true });
}
