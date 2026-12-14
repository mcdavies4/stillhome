import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { normaliseEmail } from "@/lib/security";
import { isNewCustomer } from "@/lib/referral";
import { newCustomerPct } from "@/lib/ngn-fee";

// Checkout asks whether this email gets the first-order fee discount, so it can show the lower fee before paying.
// Returns only a yes or no and the percentage. Rate limited, because the answer says whether an email has paid before.
export async function GET(req: Request) {
  const { ok } = await rateLimit(req, "new-customer", 30, 10);
  if (!ok) return NextResponse.json({ eligible: false, pct: 0 }, { status: 429 });
  const email = normaliseEmail(new URL(req.url).searchParams.get("email") ?? "");
  const pct = newCustomerPct();
  if (!email || pct <= 0) return NextResponse.json({ eligible: false, pct: 0 });
  return NextResponse.json({ eligible: await isNewCustomer(email), pct });
}
