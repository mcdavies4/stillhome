// Legitdataway (ADEX) electricity client. Validates a meter and buys tokens.
//
// Documented endpoints used here (from the Legitdataway dashboard docs):
//   GET  https://legitdataway.com/api/bill/bill-validation?meter_number=&disco=&meter_type=
//        reply: { status: "success", name }
//   POST https://legitdataway.com/api/bill
//        body:  { disco, meter_type: "prepaid"|"postpaid", meter_number, amount, bypass: false, "request-id" }
//        reply: { status, amount, charges, oldbal, newbal, token, meter_number, ... }
//   Auth header: Authorization: Token <API key>
//
// Money rule seen in the docs example: the wallet is debited amount + charges
// (300 sold, 21 charges, oldbal 92128 -> newbal 91807). Charges are ours to price in.
//
// Safety rules match legitdataway.ts: only a clean rejection is "not vended" (safe to refund).
// Timeouts, 5xx and unreadable answers are ambiguous and go to review.
//
// Config (Vercel): LEGITDATAWAY_API_KEY (shared with data), optional LEGITDATAWAY_BASE.

import { FlwError, type BillerItem, type BillPaymentResult, type ValidateResult } from "@/lib/flutterwave";
import { saveLegitBalance } from "@/lib/legitdataway";

const base = () => (process.env.LEGITDATAWAY_BASE ?? "https://legitdataway.com").trim().replace(/\/+$/, "");
const apiKey = () => (process.env.LEGITDATAWAY_API_KEY ?? "").trim();

/**
 * Our DISCO codes (the same codes autosync.ts uses) mapped to Legitdataway's disco IDs.
 * Aba and Enugu are not in the Legitdataway docs, so they are left out and cannot be routed here.
 */
export const LEGIT_DISCO_IDS: Record<string, number> = {
  abuja: 8,
  benin: 10,
  eko: 2,
  ibadan: 6,
  ikeja: 1,
  jos: 5,
  kaduna: 7,
  kano: 3,
  port: 4,
  yola: 9,
};

export const legitBillsSupports = (billerCode: string): boolean => billerCode in LEGIT_DISCO_IDS;

function notVended(message: string, raw?: unknown): FlwError {
  const e = new FlwError(message, raw);
  e.notVended = true;
  return e;
}

async function legitGet(path: string): Promise<{ http: number; body: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(`${base()}${path}`, {
      method: "GET",
      headers: { Authorization: `Token ${apiKey()}`, Accept: "application/json" },
      signal: ctrl.signal,
      cache: "no-store",
    });
    const body = await res.json().catch(() => null);
    return { http: res.status, body };
  } catch {
    throw new FlwError("Legitdataway did not answer in time while checking the meter", null);
  } finally {
    clearTimeout(timer);
  }
}

/** Check a meter number before taking money. Returns the customer name, or a not-valid result. */
export async function legitValidateElectricity(
  identifier: string,
  billerCode: string,
  itemCode: string,
): Promise<ValidateResult> {
  const disco = LEGIT_DISCO_IDS[billerCode];
  const meterType = itemCode === "postpaid" ? "postpaid" : "prepaid";
  if (!disco) {
    return { response_code: "01", response_message: "This distributor is not available right now", name: null, customer: identifier, minimum: 0, maximum: 0, fee: 0 };
  }
  const r = await legitGet(
    `/api/bill/bill-validation?meter_number=${encodeURIComponent(identifier)}&disco=${disco}&meter_type=${meterType}`,
  );
  const ok = r.http >= 200 && r.http < 300 && r.body?.status === "success" && r.body?.name;
  return {
    response_code: ok ? "00" : "01",
    response_message: ok ? "Successful" : "Meter number could not be verified",
    name: ok ? String(r.body.name).trim() : null,
    customer: identifier,
    minimum: 0,
    maximum: 0,
    fee: 0,
  };
}

/**
 * Buy electricity tokens. Throws notVended only on a clean rejection or when nothing was sent.
 * Anything unclear throws a plain error, so the order goes to review instead of an automatic refund.
 */
export async function legitVendElectricity(params: {
  billerCode: string;
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!apiKey()) throw notVended("Legitdataway isn't configured, so nothing was bought.");
  const disco = LEGIT_DISCO_IDS[params.billerCode];
  if (!disco) throw notVended("This distributor is not available on Legitdataway, so nothing was bought.");
  const meterType = params.itemCode === "postpaid" ? "postpaid" : "prepaid";

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${base()}/api/bill`, {
      method: "POST",
      headers: { Authorization: `Token ${apiKey()}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        disco,
        meter_type: meterType,
        meter_number: params.identifier,
        amount: Math.round(params.amountLocal),
        bypass: false,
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
    return {
      amount: params.amountLocal,
      flw_ref: params.reference,
      tx_ref: params.reference,
      reference: params.reference,
      extra: body?.token ? `token:${body.token}` : null,
    };
  }
  const clearlyRejected =
    (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) ||
    st === false || st === "false" || st === "failed" || st === "fail";
  if (clearlyRejected) {
    throw notVended(`Legitdataway rejected the electricity purchase (HTTP ${res.status})${msg ? `: ${msg}` : ""}`, body);
  }
  throw new FlwError(`Legitdataway electricity outcome unclear (HTTP ${res.status})`, body);
}

/** Catalogue: each supported distributor, prepaid or postpaid. The customer chooses the amount. */
export function legitElectricityCatalogue(names: Record<string, { id: number; name: string }>): BillerItem[] {
  const out: BillerItem[] = [];
  for (const code of Object.keys(LEGIT_DISCO_IDS)) {
    const d = names[code];
    if (!d) continue;
    for (const [type, n] of [["prepaid", 1], ["postpaid", 2]] as const) {
      out.push({
        id: LEGIT_DISCO_IDS[code] * 10 + n,
        biller_code: code,
        item_code: type,
        name: `${d.name} (${type})`,
        biller_name: d.name,
        short_name: code.toUpperCase(),
        amount: 0,
        fee: 0,
        country: "NG",
        is_airtime: false,
        label_name: "Meter number",
      });
    }
  }
  return out;
}

/** Order reference for an electricity vend. "LDB" keeps it apart from data ("LDW") and other providers. */
export const legitBillsReference = (orderId: string): string => `LDB${orderId.replace(/-/g, "").toLowerCase()}`;
export const isLegitBillsReference = (ref: string): boolean => /^LDB[0-9a-f]{32}$/i.test(ref);
