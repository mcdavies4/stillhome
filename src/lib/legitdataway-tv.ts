// Legitdataway (ADEX) cable TV client: DSTV and GOtv subscriptions.
//
// Documented endpoints (Legitdataway dashboard docs):
//   GET  https://legitdataway.com/api/cable/cable-validation?iuc=<iuc>&cable=<id>
//        cable IDs: DSTV 2, GOTV 1, STARTIME 3
//        reply: { status: "success", name }
//   POST https://legitdataway.com/api/cable
//        body:  { cablename: "dstv"|"gotv", cableplan, smart_card_number, "request-id" }
//        reply: { status, amount, message, oldbal, newbal, system }
//   Auth header: Authorization: Token <API key>
//
// cableplan values are the numeric Plan IDs from the Legitdataway dashboard "Cable Plans" table.
// The docs example uses names ("dstv-padi"), so the numeric form is UNCONFIRMED until one
// approved test purchase succeeds. Plans with no ID stay null and are never sold.
//
// Safety rules match legitdataway.ts: only a clean rejection is "not vended" (safe to refund).

import { FlwError, type BillerItem, type BillPaymentResult, type ValidateResult } from "@/lib/flutterwave";
import { saveLegitBalance } from "@/lib/legitdataway";

const base = () => (process.env.LEGITDATAWAY_BASE ?? "https://legitdataway.com").trim().replace(/\/+$/, "");
const apiKey = () => (process.env.LEGITDATAWAY_API_KEY ?? "").trim();

const CABLE_IDS: Record<string, { id: number; cablename: string; label: string }> = {
  dstv: { id: 2, cablename: "dstv", label: "DStv" },
  gotv: { id: 1, cablename: "gotv", label: "GOtv" },
};

type TvPlan = { billerCode: "dstv" | "gotv"; itemCode: string; name: string; price: number; cableplan: string | null };

/** Prices from the Legitdataway dashboard listing (naira). Set cableplan when the code is confirmed. */
export const LEGIT_TV_PLANS: TvPlan[] = [
  { billerCode: "gotv", itemCode: "gotv-easy", name: "GOtv Easy", price: 4000, cableplan: "16" },
  { billerCode: "gotv", itemCode: "gotv-starter", name: "GOtv Starter", price: 6000, cableplan: "17" },
  { billerCode: "gotv", itemCode: "gotv-select", name: "GOtv Select", price: 11000, cableplan: "18" },
  { billerCode: "gotv", itemCode: "gotv-sports", name: "GOtv Sports", price: 21000, cableplan: "19" },
  { billerCode: "dstv", itemCode: "dstv-premium", name: "DStv Premium", price: 44500, cableplan: "1" },
  { billerCode: "dstv", itemCode: "dstv-premium-french", name: "DStv Premium + French", price: 69000, cableplan: "2" },
  { billerCode: "dstv", itemCode: "dstv-french-plus", name: "DStv French Plus", price: 24500, cableplan: "3" },
  { billerCode: "dstv", itemCode: "dstv-great-wall", name: "DStv Great Wall", price: 3800, cableplan: "5" },
  { billerCode: "dstv", itemCode: "dstv-french-touch", name: "DStv French Touch", price: 7000, cableplan: "6" },
  { billerCode: "dstv", itemCode: "dstv-french-11", name: "DStv French 11", price: 10800, cableplan: "7" },
  { billerCode: "dstv", itemCode: "dstv-select", name: "DStv Select", price: 11000, cableplan: "10" },
  { billerCode: "dstv", itemCode: "dstv-sports", name: "DStv Sports", price: 21000, cableplan: "11" },
  { billerCode: "dstv", itemCode: "dstv-starter", name: "DStv Starter", price: 6000, cableplan: "12" },
  { billerCode: "dstv", itemCode: "dstv-box-office", name: "DStv Box Office", price: 1200000, cableplan: "4" },
  { billerCode: "dstv", itemCode: "dstv-movie-bundle-e36", name: "DStv Movie Bundle Add-on E36", price: 3500, cableplan: "8" },
  { billerCode: "dstv", itemCode: "dstv-hdpvr-access", name: "DStv HDPVR Access Service", price: 6000, cableplan: "9" },
  { billerCode: "dstv", itemCode: "dstv-premium-streaming", name: "DStv Premium Streaming Subscription", price: 44500, cableplan: "13" },
  { billerCode: "dstv", itemCode: "dstv-sports-streaming", name: "DStv Sports Streaming", price: 21000, cableplan: "14" },
  { billerCode: "dstv", itemCode: "dstv-starter-streaming", name: "DStv Starter Streaming", price: 6000, cableplan: "15" },
];

export const legitTvSupports = (billerCode: string): boolean => billerCode in CABLE_IDS;

function notVended(message: string, raw?: unknown): FlwError {
  const e = new FlwError(message, raw);
  e.notVended = true;
  return e;
}

/** Check an IUC before taking money. Returns the customer name, or not valid. */
export async function legitValidateTv(identifier: string, billerCode: string): Promise<ValidateResult> {
  const cable = CABLE_IDS[billerCode];
  const notValid = (msg: string): ValidateResult => ({
    response_code: "01", response_message: msg, name: null, customer: identifier, minimum: 0, maximum: 0, fee: 0,
  });
  if (!cable) return notValid("This TV provider is not available right now");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(`${base()}/api/cable/cable-validation?iuc=${encodeURIComponent(identifier)}&cable=${cable.id}`, {
      method: "GET",
      headers: { Authorization: `Token ${apiKey()}`, Accept: "application/json" },
      signal: ctrl.signal,
      cache: "no-store",
    });
    const body: any = await res.json().catch(() => null);
    const ok = res.status >= 200 && res.status < 300 && body?.status === "success" && body?.name;
    if (!ok) return notValid("IUC number could not be verified");
    return { response_code: "00", response_message: "Successful", name: String(body.name).trim(), customer: identifier, minimum: 0, maximum: 0, fee: 0 };
  } catch {
    return notValid("Could not reach the TV provider to verify this IUC");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Buy a TV subscription. Throws notVended only on a clean rejection or when nothing was sent.
 * Anything unclear throws a plain error, so the order goes to review instead of an automatic refund.
 */
export async function legitVendTv(params: {
  billerCode: string;
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!apiKey()) throw notVended("Legitdataway isn't configured, so nothing was bought.");
  const cable = CABLE_IDS[params.billerCode];
  const plan = LEGIT_TV_PLANS.find((p) => p.billerCode === params.billerCode && p.itemCode === params.itemCode);
  if (!cable || !plan) throw notVended("That TV plan is not available on Legitdataway, so nothing was bought.");
  if (!plan.cableplan) throw notVended("That TV plan has no Legitdataway code yet, so nothing was bought.");
  if (Math.round(plan.price) !== Math.round(params.amountLocal)) {
    throw notVended("That TV plan's price has changed, so nothing was bought.");
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${base()}/api/cable`, {
      method: "POST",
      headers: { Authorization: `Token ${apiKey()}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        cablename: cable.cablename,
        cableplan: plan.cableplan,
        smart_card_number: params.identifier,
        "request-id": params.reference,
      }),
      signal: ctrl.signal,
      cache: "no-store",
    });
  } catch {
    clearTimeout(timer);
    throw new FlwError("Legitdataway did not answer in time; the outcome is unknown", null);
  }
  clearTimeout(timer);
  const body: any = await res.json().catch(() => null);
  const st = body?.status;
  const msg = String(body?.message ?? "");
  const ok = res.status >= 200 && res.status < 300 && (st === "success" || st === true || st === "successful");

  if (ok) {
    await saveLegitBalance(body);
    return { amount: params.amountLocal, flw_ref: params.reference, tx_ref: params.reference, reference: params.reference, extra: null };
  }
  const clearlyRejected =
    (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) ||
    st === false || st === "false" || st === "failed" || st === "fail";
  if (clearlyRejected) {
    throw notVended(`Legitdataway rejected the TV purchase (HTTP ${res.status})${msg ? `: ${msg}` : ""}`, body);
  }
  throw new FlwError(`Legitdataway TV outcome unclear (HTTP ${res.status})`, body);
}

/** Catalogue: only plans with a confirmed cableplan code are listed, so nothing unconfirmed is sold. */
export function legitTvCatalogue(): BillerItem[] {
  return LEGIT_TV_PLANS.filter((p) => p.cableplan).map((p, i) => ({
    id: 9000 + i,
    biller_code: p.billerCode,
    item_code: p.itemCode,
    name: p.name,
    biller_name: CABLE_IDS[p.billerCode].label,
    short_name: p.billerCode.toUpperCase(),
    amount: p.price,
    fee: 0,
    country: "NG",
    is_airtime: false,
    label_name: "Smart card number",
  }));
}
