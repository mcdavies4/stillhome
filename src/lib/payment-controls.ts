import { supabaseAdmin } from "@/lib/supabase";
import { getWallet } from "@/lib/wallet";

// Controls on naira orders, so one payer, one email or one meter/number cannot move large amounts quickly,
// and so large orders come only from a verified account. Thresholds are env-tunable.
//
// The existing velocity check works in pence and naira orders store 0 there, so its value caps never fire
// for naira. These checks use amount_ngn instead. Value caps count only paid or fulfilled orders, so an
// abandoned payment page does not block a real customer.

const num = (v: string | undefined, d: number) => {
  if (v === undefined || v.trim() === "") return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

export type ControlResult = { ok: true } | { ok: false; reason: string; message: string; alert: boolean };

const SETTLED = ["paid", "fulfilled"];

export async function checkNgnControls(p: {
  email: string;
  identifier: string;
  amountNgn: number;
  signedInEmail: string | null;
}): Promise<ControlResult> {
  const verifiedAbove = num(process.env.NGN_VERIFIED_PAYER_ABOVE, 50000);
  const maxPerEmailDay = num(process.env.NGN_MAX_PER_EMAIL_DAY, 200000);
  const maxPerIdentifierDay = num(process.env.NGN_MAX_PER_IDENTIFIER_DAY, 100000);

  // 1. Large orders need a signed-in account with a wallet. The wallet only opens after Flutterwave confirms the BVN or NIN.
  if (p.amountNgn > verifiedAbove) {
    const wallet = p.signedInEmail && p.signedInEmail === p.email ? await getWallet(p.email) : null;
    if (!wallet) {
      return {
        ok: false,
        reason: "verified_payer",
        message: `Orders above ₦${verifiedAbove.toLocaleString()} need a verified Nolgic account. Sign in and open your wallet, then try again.`,
        alert: false,
      };
    }
  }

  const db = supabaseAdmin();
  const since = new Date(Date.now() - 86400_000).toISOString();

  // 2. Total paid by this email in the last 24 hours.
  const { data: byEmail, error: eErr } = await db
    .from("orders")
    .select("amount_ngn")
    .eq("email", p.email)
    .in("status", SETTLED)
    .gte("created_at", since);
  if (eErr) throw eErr;
  const emailTotal = (byEmail ?? []).reduce((a, o) => a + Number(o.amount_ngn ?? 0), 0);
  if (emailTotal + p.amountNgn > maxPerEmailDay) {
    return {
      ok: false,
      reason: "email_value_day",
      message: "For your security this order needs review. Please contact nolgichq@gmail.com if you believe this is a mistake.",
      alert: true,
    };
  }

  // 3. Total paid to this meter or phone number in the last 24 hours, whoever pays.
  const { data: byId, error: iErr } = await db
    .from("orders")
    .select("amount_ngn")
    .eq("identifier", p.identifier)
    .in("status", SETTLED)
    .gte("created_at", since);
  if (iErr) throw iErr;
  const idTotal = (byId ?? []).reduce((a, o) => a + Number(o.amount_ngn ?? 0), 0);
  if (idTotal + p.amountNgn > maxPerIdentifierDay) {
    return {
      ok: false,
      reason: "identifier_value_day",
      message: "This meter or number has reached today's limit. Please try again tomorrow or contact nolgichq@gmail.com.",
      alert: true,
    };
  }

  return { ok: true };
}
