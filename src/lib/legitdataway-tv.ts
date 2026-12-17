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
  // cablename for the purchase call is UNCONFIRMED until one approved StarTimes test purchase succeeds.
  startimes: { id: 3, cablename: "startimes", label: "StarTimes" },
};

type TvPlan = { billerCode: "dstv" | "gotv" | "startimes"; itemCode: string; name: string; price: number; cableplan: string | null };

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
  { billerCode: "startimes", itemCode: "startimes-shs-19800-monthly", name: "StarTimes SHS 19,800 Monthly", price: 19800, cableplan: "45" },
  { billerCode: "startimes", itemCode: "startimes-shs-21000-monthly", name: "StarTimes SHS 21,000 Monthly", price: 21000, cableplan: "46" },
  { billerCode: "startimes", itemCode: "startimes-shs-39000-monthly", name: "StarTimes SHS 39,000 Monthly", price: 39000, cableplan: "47" },
  { billerCode: "startimes", itemCode: "startimes-shs-12000-monthly", name: "StarTimes SHS 12,000 Monthly", price: 12000, cableplan: "44" },
  { billerCode: "startimes", itemCode: "startimes-shs-4900-weekly", name: "StarTimes SHS 4,900 Weekly", price: 4900, cableplan: "42" },
  { billerCode: "startimes", itemCode: "startimes-shs-9100-weekly", name: "StarTimes SHS 9,100 Weekly", price: 9100, cableplan: "43" },
  { billerCode: "startimes", itemCode: "startimes-shs-2800-weekly", name: "StarTimes SHS 2,800 Weekly", price: 2800, cableplan: "40" },
  { billerCode: "startimes", itemCode: "startimes-shs-4620-weekly", name: "StarTimes SHS 4,620 Weekly", price: 4620, cableplan: "41" },
  { billerCode: "startimes", itemCode: "startimes-global-dish-21000-monthly", name: "StarTimes Global (Dish) 21,000 1 Month", price: 21000, cableplan: "38" },
  { billerCode: "startimes", itemCode: "startimes-global-dish-7000-weekly", name: "StarTimes Global (Dish) 7,000 1 Week", price: 7000, cableplan: "39" },
  { billerCode: "startimes", itemCode: "startimes-super-antenna-3200-weekly", name: "StarTimes Super (Antenna) 3,200 1 Week", price: 3200, cableplan: "35" },
  { billerCode: "startimes", itemCode: "startimes-super-antenna-9500-monthly", name: "StarTimes Super (Antenna) 9,500 1 Month", price: 9500, cableplan: "36" },
  { billerCode: "startimes", itemCode: "startimes-classic-dish-2500-weekly", name: "StarTimes Classic (Dish) 2,500 1 Week", price: 2500, cableplan: "37" },
  { billerCode: "startimes", itemCode: "startimes-chinese-dish-21000-monthly", name: "StarTimes Chinese (Dish) 21,000 1 Month", price: 21000, cableplan: "30" },
  { billerCode: "startimes", itemCode: "startimes-nova-antenna-2100-monthly", name: "StarTimes Nova (Antenna) 2,100 1 Month", price: 2100, cableplan: "31" },
  { billerCode: "startimes", itemCode: "startimes-classic-dish-2300-weekly", name: "StarTimes Classic (Dish) 2,300 1 Week", price: 2300, cableplan: "32" },
  { billerCode: "startimes", itemCode: "startimes-classic-dish-7400-monthly", name: "StarTimes Classic (Dish) 7,400 1 Month", price: 7400, cableplan: "33" },
  { billerCode: "startimes", itemCode: "startimes-nova-dish-700-weekly", name: "StarTimes Nova (Dish) 700 1 Week", price: 700, cableplan: "34" },
  { billerCode: "startimes", itemCode: "startimes-super-dish-9800-monthly", name: "StarTimes Super (Dish) 9,800 1 Month", price: 9800, cableplan: "24" },
  { billerCode: "startimes", itemCode: "startimes-nova-antenna-700-weekly", name: "StarTimes Nova (Antenna) 700 1 Week", price: 700, cableplan: "25" },
  { billerCode: "startimes", itemCode: "startimes-basic-antenna-1400-weekly", name: "StarTimes Basic (Antenna) 1,400 1 Week", price: 1400, cableplan: "26" },
  { billerCode: "startimes", itemCode: "startimes-basic-antenna-4000-monthly", name: "StarTimes Basic (Antenna) 4,000 1 Month", price: 4000, cableplan: "21" },
  { billerCode: "startimes", itemCode: "startimes-basic-dish-5100-monthly", name: "StarTimes Basic (Dish) 5,100 1 Month", price: 5100, cableplan: "22" },
  { billerCode: "startimes", itemCode: "startimes-classic-antenna-6000-monthly", name: "StarTimes Classic (Antenna) 6,000 1 Month", price: 6000, cableplan: "23" },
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
