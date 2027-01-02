import { NextResponse } from "next/server";
import { sameOrigin, sessionEmail } from "@/lib/account";
import { verifyWalletPin } from "@/lib/wallet-pin";
import { creditWallet, debitWallet, WalletError } from "@/lib/wallet-ledger";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimit } from "@/lib/ratelimit";
import { BLOCKED, SMS_MAX, cleanNumbers, smsParts } from "@/lib/sms-shared";
import { sendChunk } from "@/lib/sms-send";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const price = () => Number(process.env.SMS_PRICE_NGN) || 0;
const providerReady = () =>
  process.env.SMS_PROVIDER === "termii" &&
  !!process.env.TERMII_API_KEY?.trim() &&
  !!process.env.TERMII_BASE_URL?.trim();

export async function GET(req: Request) {
  const email = sessionEmail(req);
  if (!email) return fail("Sign in first.", 401);
  const db = supabaseAdmin();
  const [s, b] = await Promise.all([
    db.from("sms_senders").select("sender,status").eq("email", email),
    db.from("sms_batches").select("id,sender,message,total_ngn,sent,failed,unknown,refunded_ngn,status,created_at").eq("email", email).order("created_at", { ascending: false }).limit(20),
  ]);
  if (s.error || b.error) return fail("Could not load SMS history.", 500);
  return NextResponse.json({ senders: s.data ?? [], batches: b.data ?? [], price: price() });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad request", 403);
  const email = sessionEmail(req);
  if (!email) return fail("Sign in first.", 401);
  if (process.env.SMS_ENABLED !== "1" || !price()) return fail("SMS isn't switched on yet.", 503);
  if (!(await rateLimit(req, "sms", 10, 60)).ok) return fail("Too many tries. Please wait.", 429);
  const body: any = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Bad request");
  const sender = String(body.sender ?? "").trim();
  const db = supabaseAdmin();

  if (body.action === "sender") {
    const useCase = String(body.useCase ?? "").trim().slice(0, 300);
    if (!/^[A-Za-z0-9 ]{3,11}$/.test(sender) || useCase.length < 10) return fail("Use a 3-11 character name and describe what you'll send.");
    const { error } = await db.from("sms_senders").insert({ email, sender, use_case: useCase });
    return error ? fail("You've already requested that name.") : NextResponse.json({ ok: true });
  }

  // Never take a wallet payment unless a real provider is configured.
  if (!providerReady()) return fail("SMS delivery is not configured yet. Please try again later.", 503);

  const id = String(body.id ?? "");
  const message = String(body.message ?? "").trim();
  const to = cleanNumbers(String(body.numbers ?? ""));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Bad request");
  if (body.consent !== true) return fail("Confirm these people agreed to hear from you.");
  if (!message || message.length > 459) return fail("Write a message of up to 459 characters.");
  if (BLOCKED.test(message)) return fail("Messages asking about PINs, OTPs or bank details aren't allowed.");
  if (!to.length || to.length > SMS_MAX) return fail(`Add 1 to ${SMS_MAX} Nigerian mobile numbers.`);
  const { data: ok } = await db.from("sms_senders").select("id").eq("email", email).eq("sender", sender).eq("status", "approved").maybeSingle();
  if (!ok) return fail("That sender name isn't approved yet.");
  const pin = await verifyWalletPin(email, String(body.pin ?? ""));
  if (pin !== "ok") return fail("Check your wallet PIN.", 401);

  const { parts, unicode } = smsParts(message);
  const total = Math.ceil(to.length * parts * price());
  const { error: dup } = await db.from("sms_batches").insert({ id, email, sender, message, recipients: to, parts, total_ngn: total });
  if (dup) return fail("This batch was already submitted. Check your history.", 409);
  try {
    await debitWallet(email, total, `pay-sms-${id}`, "bulk SMS");
  } catch (e) {
    await db.from("sms_batches").update({ status: "unpaid" }).eq("id", id);
    return e instanceof WalletError ? fail("Not enough in your wallet.", 402) : fail("Payment failed. Check your history before retrying.", 500);
  }
  await db.from("sms_batches").update({ status: "sending" }).eq("id", id);

  const count = { sent: 0, failed: 0, unknown: 0 };
  const results: object[] = [];
  for (let i = 0; i < to.length; i += 100) {
    const chunk = to.slice(i, i + 100);
    const r = await sendChunk(chunk, sender, message, unicode);
    count[r.state] += chunk.length;
    results.push({ from: i, size: chunk.length, ...r });
  }
  const refund = Math.floor(count.failed * parts * price());
  if (refund > 0) await creditWallet(email, refund, `refund-sms-${id}`, "SMS refund");
  await db.from("sms_batches").update({ ...count, results, refunded_ngn: refund, status: count.unknown ? "check" : "done" }).eq("id", id);
  return NextResponse.json({ ok: true, ...count, refunded: refund });
}
