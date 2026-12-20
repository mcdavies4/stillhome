// Legitdataway (ADEX) client for data bundles. A second data provider next to SMEPlug.
//
// Documented endpoint used here:
//   POST https://legitdataway.com/api/data
//     headers: Authorization: Token <API key>
//     body:    { network, phone, data_plan, bypass: false, "request-id": <unique id> }
//     reply:   { status, amount, oldbal, newbal, message }
//
// Safety rules (same idea as smeplug.ts):
//   - Only a clean, documented rejection is "not vended" (safe to refund).
//   - Timeouts, 5xx and unreadable answers are ambiguous: NOT refundable, go to review.
//   - There is no requery endpoint in our integration, so status checks return "pending".
//
// Config (Vercel): LEGITDATAWAY_API_KEY (secret, sent as "Token"), optional LEGITDATAWAY_BASE.
// Which provider sells data is chosen by BILLS_DATA_PROVIDER in bills.ts, not here.

import { FlwError, type BillerItem, type BillPaymentResult } from "@/lib/flutterwave";
import { customerPrice, noteWallet } from "@/lib/pricing-rules";
import { toLocalPhone } from "@/lib/vtpass";

const base = () => (process.env.LEGITDATAWAY_BASE ?? "https://legitdataway.com").trim().replace(/\/+$/, "");
const apiKey = () => (process.env.LEGITDATAWAY_API_KEY ?? "").trim();

export const legitConfigured = () => !!apiKey();

/** Legitdataway network IDs. These differ from SMEPlug: Glo is 3, 9mobile is 4. */
export const LEGIT_NETWORK_IDS = { MTN: 1, AIRTEL: 2, GLO: 3, "9MOBILE": 4 } as const;

const NETWORK_NAMES: Record<keyof typeof LEGIT_NETWORK_IDS, { biller_code: string; biller_name: string }> = {
  MTN: { biller_code: "MTN", biller_name: "MTN" },
  AIRTEL: { biller_code: "AIRTEL", biller_name: "Airtel" },
  GLO: { biller_code: "GLO", biller_name: "Glo" },
  "9MOBILE": { biller_code: "9MOBILE", biller_name: "9mobile" },
};

/**
 * Plans we sell, keyed by Legitdataway's plan ID. Price is the wholesale amount (what Legitdataway
 * charges us), in naira. The customer price is sellPrice(price, "data_legitdataway"), the same markup as SMEPlug data.
 * Tuple: [plan id, network, size, wholesale price, validity, optional tag shown in the name].
 * Update this list when Legitdataway changes prices or plans.
 */
type LegitPlan = [number, keyof typeof LEGIT_NETWORK_IDS, string, number, string, string?];
const LEGIT_PLANS: LegitPlan[] = [
  // MTN
  [284, "MTN", "20GB", 7350, "30 days"],
  [285, "MTN", "25GB", 6860, "30 days"],
  [286, "MTN", "25GB", 8820, "30 days"],
  [287, "MTN", "34GB", 9800, "30 days"],
  [288, "MTN", "36GB", 10780, "30 days"],
  [289, "MTN", "40GB", 8820, "60 days"],
  [290, "MTN", "65GB", 15680, "30 days"],
  [291, "MTN", "75GB", 17640, "30 days"],
  [292, "MTN", "90GB", 24500, "60 days"],
  [293, "MTN", "165GB", 34300, "30 days"],
  [294, "MTN", "250GB", 53900, "30 days"],
  [295, "MTN", "800GB", 122500, "1 year"],
  [374, "MTN", "4GB", 980, "2 days"],
  [377, "MTN", "5GB", 1176, "2 days"],
  [378, "MTN", "6.5GB", 1470, "2 days"],
  [315, "MTN", "1GB", 530, "30 days", "SME"],
  [38, "MTN", "2GB", 850, "30 days", "SME"],
  [322, "MTN", "1GB", 286, "30 days", "Corporate"],
  [323, "MTN", "2GB", 486, "30 days", "Corporate"],
  [324, "MTN", "3GB", 706, "30 days", "Corporate"],
  [325, "MTN", "5GB", 1416, "30 days", "Corporate"],
  // Airtel
  [296, "AIRTEL", "8GB", 1976, "30 days"],
  [297, "AIRTEL", "60GB", 9816, "1 year"],
  [326, "AIRTEL", "1.2GB", 208, "7 days"],
  [327, "AIRTEL", "2GB", 304, "7 days"],
  [328, "AIRTEL", "3.2GB", 496, "7 days"],
  [331, "AIRTEL", "20GB", 2896, "30 days"],
  [375, "AIRTEL", "6GB", 2475, "7 days"],
  [376, "AIRTEL", "10GB", 2970, "7 days"],
  [379, "AIRTEL", "300MB", 140, "7 days", "SME"],
  [380, "AIRTEL", "500MB", 200, "7 days", "SME"],
  [381, "AIRTEL", "1GB", 400, "30 days", "SME"],
  // Glo
  [298, "GLO", "45MB", 45, "1 day"],
  [299, "GLO", "100MB", 98, "1 day"],
  [300, "GLO", "200MB", 196, "2 days"],
  [301, "GLO", "1.5GB", 294, "1 day"],
  [302, "GLO", "3GB", 735, "2 days"],
  [303, "GLO", "2.5GB", 490, "2 days"],
  [304, "GLO", "1.5GB", 490, "7 days"],
  [305, "GLO", "2.6GB", 980, "30 days"],
  [306, "GLO", "5GB", 1470, "30 days"],
  [307, "GLO", "6.15GB", 1960, "30 days"],
  [308, "GLO", "7.25GB", 2450, "30 days"],
  [309, "GLO", "10GB", 2940, "30 days"],
  [310, "GLO", "12.5GB", 3920, "30 days"],
  [311, "GLO", "16GB", 4900, "30 days"],
  [312, "GLO", "20GB", 5880, "30 days"],
  [314, "GLO", "28GB", 7840, "30 days"],
  [70, "GLO", "200MB", 90, "30 days", "Corporate"],
  [71, "GLO", "500MB", 200, "30 days", "Corporate"],
  [72, "GLO", "1GB", 410, "30 days", "Corporate"],
  [73, "GLO", "2GB", 830, "30 days", "Corporate"],
  [74, "GLO", "3GB", 1245, "30 days", "Corporate"],
  [75, "GLO", "5GB", 2075, "30 days", "Corporate"],
  [76, "GLO", "10GB", 4150, "30 days", "Corporate"],
  // 9mobile
  [85, "9MOBILE", "500MB", 250, "30 days", "Corporate"],
  [86, "9MOBILE", "1GB", 500, "30 days", "Corporate"],
  [87, "9MOBILE", "2GB", 1000, "30 days", "Corporate"],
  [88, "9MOBILE", "3GB", 1500, "30 days", "Corporate"],
  [89, "9MOBILE", "4GB", 2000, "30 days", "Corporate"],
  [90, "9MOBILE", "5GB", 2500, "30 days", "Corporate"],
  [91, "9MOBILE", "10GB", 5000, "30 days", "Corporate"],
  [62, "9MOBILE", "2GB", 800, "30 days", "SME"],
  [61, "9MOBILE", "1.1GB", 400, "30 days", "SME"],
  [68, "9MOBILE", "1.5GB", 880, "30 days"],
  [69, "9MOBILE", "500MB", 450, "30 days"],
];

/** Our order reference, sent as Legitdataway's request-id: "LDW" + the order UUID without dashes. */
export function legitReference(orderId: string): string {
  return `LDW${orderId.replace(/-/g, "").toLowerCase()}`;
}

export function isLegitReference(ref: string): boolean {
  return /^LDW[0-9a-f]{32}$/i.test(ref);
}

/** Item code for a Legitdataway data plan: "legit:<plan id>". */
export const isLegitDataItem = (itemCode: string): boolean => String(itemCode).startsWith("legit:");

function planFor(itemCode: string): LegitPlan | undefined {
  const m = /^legit:(\d+)$/.exec(String(itemCode));
  if (!m) return undefined;
  const id = Number(m[1]);
  return LEGIT_PLANS.find((p) => p[0] === id);
}

/** Data plans we sell via Legitdataway. Empty until LEGITDATAWAY_API_KEY is set, so nothing is listed without a key. */
export function legitDataCatalogue(): BillerItem[] {
  if (!legitConfigured()) return [];
  return LEGIT_PLANS.map((p, i) => {
    const [id, net, size, price, validity, tag] = p;
    noteWallet(`legit:${id}`, price);
    const net_ = NETWORK_NAMES[net];
    const label = `${size} - ${validity}${tag ? ` (${tag})` : ""}`;
    return {
      id: 710000 + i,
      biller_code: net_.biller_code,
      item_code: `legit:${id}`,
      name: `${label} (Data)`, // the site files items under Data by matching the name
      biller_name: net_.biller_name,
      short_name: net_.biller_name,
      amount: customerPrice(`legit:${id}`, price, "data_legitdataway"),
      fee: 0,
      country: "NG",
      is_airtime: false,
      label_name: "Phone number",
    } as BillerItem;
  });
}

/** The customer price for one Legitdataway data item, or null if it isn't on sale. */
export function legitItemSellPrice(itemCode: string): number | null {
  const p = planFor(itemCode);
  return p ? customerPrice(itemCode, p[3], "data_legitdataway") : null;
}

function notVended(message: string, raw?: unknown): FlwError {
  const e = new FlwError(message, raw);
  e.notVended = true;
  return e;
}

async function legitCall(body: Record<string, unknown>): Promise<{ http: number; body: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${base()}/api/data`, {
      method: "POST",
      headers: { Authorization: `Token ${apiKey()}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      cache: "no-store",
    });
  } catch {
    clearTimeout(timer);
    throw new FlwError("Legitdataway did not answer in time; the outcome is unknown", null);
  }
  clearTimeout(timer);
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { http: res.status, body: json };
}

/**
 * Buy a data plan. Throws notVended only on a clean rejection or when nothing was sent.
 * Anything unclear throws a plain error, so the order goes to review instead of an automatic refund.
 */
export async function legitVendData(params: {
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!legitConfigured()) throw notVended("Legitdataway isn't configured, so nothing was bought.");
  const plan = planFor(params.itemCode);
  if (!plan) throw notVended("Unknown Legitdataway data plan");
  if (customerPrice(params.itemCode, plan[3], "data_legitdataway") !== Math.round(params.amountLocal)) {
    throw notVended("That data plan's price has changed or it is no longer on sale, so nothing was bought.");
  }
  const phone = toLocalPhone(params.identifier);
  if (!phone) throw notVended("The phone number for this data vend isn't a valid Nigerian mobile");

  const r = await legitCall({
    network: LEGIT_NETWORK_IDS[plan[1]],
    phone,
    data_plan: plan[0],
    bypass: false,
    "request-id": params.reference,
  });
  const st = r.body?.status;
  const msg = String(r.body?.message ?? "");
  const ok = r.http >= 200 && r.http < 300 && (st === true || st === "true" || st === "success" || st === "successful");
  if (ok) {
    await saveLegitBalance(r.body);
    return { amount: params.amountLocal, flw_ref: params.reference, tx_ref: params.reference, reference: params.reference, extra: null };
  }
  const clearlyRejected =
    (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) ||
    st === false || st === "false" || st === "failed" || st === "fail";
  if (clearlyRejected) {
    throw notVended(`Legitdataway rejected the data purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, r.body);
  }
  throw new FlwError(`Legitdataway data outcome unclear (HTTP ${r.http})`, r.body);
}

/**
 * Keep the wallet balance Legitdataway reports on each purchase reply (newbal). It has no balance endpoint,
 * so this is the only source. Best effort: a failure here must never change the outcome of a purchase.
 */
export async function saveLegitBalance(body: any): Promise<void> {
  try {
    const bal = Number(body?.newbal);
    if (!Number.isFinite(bal)) return;
    const { supabaseAdmin } = await import("@/lib/supabase");
    await supabaseAdmin()
      .from("provider_balances")
      .upsert({ provider: "legitdataway", balance: bal, currency: "NGN", source: "vend_reply", updated_at: new Date().toISOString() });
  } catch (e) {
    console.error("[legitdataway] could not save balance", (e as any)?.message ?? e);
  }
}

/** Last balance Legitdataway reported on a purchase reply, or null if none has been seen yet. */
export async function legitStoredBalance(): Promise<{ balance: number; updatedAt: string } | null> {
  const { supabaseAdmin } = await import("@/lib/supabase");
  const { data, error } = await supabaseAdmin()
    .from("provider_balances")
    .select("balance,updated_at")
    .eq("provider", "legitdataway")
    .maybeSingle();
  if (error) throw error;
  return data ? { balance: Number(data.balance), updatedAt: String(data.updated_at) } : null;
}

/**
 * Live wallet balance from Legitdataway's account endpoint, using the account username and password
 * (HTTP Basic). Stores the result in provider_balances so the admin shows the same figure as the dashboard.
 * Throws if the credentials are missing or the answer is not a success; the caller falls back to the stored value.
 */
export async function legitLiveBalance(): Promise<{ balance: number; updatedAt: string }> {
  const user = (process.env.LEGITDATAWAY_USERNAME ?? "").trim();
  const pass = (process.env.LEGITDATAWAY_PASSWORD ?? "").trim();
  if (!user || !pass) throw new Error("Legitdataway username/password not set");
  const res = await fetch(`${base()}/api/user`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });
  const body: any = await res.json().catch(() => null);
  if (!res.ok || String(body?.status).toLowerCase() !== "success") {
    throw new Error(`Legitdataway balance check failed (HTTP ${res.status})`);
  }
  const bal = Number(String(body?.balance ?? "").replace(/,/g, ""));
  if (!Number.isFinite(bal)) throw new Error("Legitdataway balance reply was not a number");
  const updatedAt = new Date().toISOString();
  try {
    const { supabaseAdmin } = await import("@/lib/supabase");
    await supabaseAdmin()
      .from("provider_balances")
      .upsert({ provider: "legitdataway", balance: bal, currency: "NGN", source: "balance_check", updated_at: updatedAt });
  } catch (e) {
    console.error("[legitdataway] could not save live balance", (e as any)?.message ?? e);
  }
  return { balance: bal, updatedAt };
}
