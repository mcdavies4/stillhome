// QuicklySIM client for data bundles, via its Topupmate API (API-key auth).
//
// Documented endpoints used here:
//   GET  /api/data-plan                      → [{ plan_id, network, network_type, plan_name, price, validate }]
//   POST /topupmate/api/data                 → { status: "success" | "fail", Status, true_response }
//     headers: Authorization: Token <API key>
//     body:    { network: "1"|"2"|"3"|"4", mobile_number, plan, ref, ported_number: false }
//   Networks: 1 MTN, 2 Glo, 3 9mobile, 4 Airtel.
//
// Safety rules (same idea as smeplug.ts and legitdataway.ts):
//   - A documented "fail" or a 4xx rejection is "not vended" (refundable).
//   - Timeouts, 5xx and unclear answers are NOT refundable and go to review.
//   - No status endpoint is used, so unclear orders stay "pending".
//
// Config (Vercel): QUICKLYSIM_API_KEY (secret, sent as "Token"), optional QUICKLYSIM_BASE.
// Which provider sells data is chosen by BILLS_DATA_PROVIDER in bills.ts, not here.

import { FlwError, type BillerItem, type BillPaymentResult } from "@/lib/flutterwave";
import { customerPrice, noteWallet } from "@/lib/pricing-rules";
import { toLocalPhone } from "@/lib/vtpass";

const base = () => (process.env.QUICKLYSIM_BASE ?? "https://quicklysim.com").trim().replace(/\/+$/, "");
const apiKey = () => (process.env.QUICKLYSIM_API_KEY ?? "").trim();

export const quicklyConfigured = () => !!apiKey();

/** QuicklySIM network IDs (Topupmate). */
export const QUICKLY_NETWORK_IDS: Record<string, string> = { MTN: "1", GLO: "2", "9MOBILE": "3", AIRTEL: "4" };

const NETWORK_NAMES: Record<string, string> = { MTN: "MTN", GLO: "Glo", "9MOBILE": "9mobile", AIRTEL: "Airtel" };

/** Our order reference, sent as the Topupmate "ref": "QSM" + the order UUID without dashes. */
export function quicklyReference(orderId: string): string {
  return `QSM${orderId.replace(/-/g, "").toLowerCase()}`;
}

export function isQuicklyReference(ref: string): boolean {
  return /^QSM[0-9a-f]{32}$/i.test(ref);
}

/** Item code for a QuicklySIM data plan: "qsim:<plan id>". */
export const isQuicklyDataItem = (itemCode: string): boolean => String(itemCode).startsWith("qsim:");

type Plan = { id: number; net: string; name: string; validity: string; type: string; price: number };

const CACHE_MS = 5 * 60 * 1000;
let cache: { at: number; plans: Plan[] } | null = null;

async function fetchPlans(): Promise<Plan[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${base()}/api/data-plan`, {
      method: "GET",
      // The price is the account's tier price when authenticated, so send the key when we have one.
      headers: { Accept: "application/json", ...(apiKey() ? { Authorization: `Token ${apiKey()}` } : {}) },
      signal: ctrl.signal,
      cache: "no-store",
    });
  } catch {
    clearTimeout(timer);
    throw new FlwError("QuicklySIM plans unavailable (no answer)", null);
  }
  clearTimeout(timer);
  const body: any = await res.json().catch(() => null);
  if (res.status < 200 || res.status >= 300 || !Array.isArray(body)) {
    throw new FlwError(`QuicklySIM plans unavailable (HTTP ${res.status})`, body);
  }
  const plans: Plan[] = [];
  for (const p of body) {
    const net = String(p?.network ?? "").toUpperCase();
    const price = Number(p?.price);
    const id = Number(p?.plan_id);
    if (!QUICKLY_NETWORK_IDS[net] || !Number.isInteger(id) || !Number.isFinite(price) || price <= 0) continue;
    plans.push({
      id,
      net,
      name: String(p?.plan_name ?? "Plan"),
      validity: String(p?.validate ?? ""),
      type: String(p?.network_type ?? ""),
      price,
    });
  }
  return plans;
}

async function plans(): Promise<Plan[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.plans;
  const fresh = await fetchPlans();
  cache = { at: Date.now(), plans: fresh };
  return fresh;
}

/** Data plans we sell via QuicklySIM, priced with the same markup as SMEPlug data. Empty without a key. */
export async function quicklyDataCatalogue(): Promise<BillerItem[]> {
  if (!quicklyConfigured()) return [];
  const list = await plans();
  return list.map((p, i) => {
    const tag = p.type && p.type.toUpperCase() !== "GIFTING" ? ` (${p.type.charAt(0)}${p.type.slice(1).toLowerCase()})` : "";
    const validity = p.validity ? ` - ${p.validity}` : "";
    noteWallet(`qsim:${p.id}`, p.price);
    return {
      id: 720000 + i,
      biller_code: p.net,
      item_code: `qsim:${p.id}`,
      name: `${p.name}${validity}${tag} (Data)`, // the site files items under Data by matching the name
      biller_name: NETWORK_NAMES[p.net],
      short_name: NETWORK_NAMES[p.net],
      amount: customerPrice(`qsim:${p.id}`, p.price, "data_quicklysim"),
      fee: 0,
      country: "NG",
      is_airtime: false,
      label_name: "Phone number",
    } as BillerItem;
  });
}

/** Airtime networks we sell via QuicklySIM (Topupmate). Variable amount, so price 0. Empty without a key. */
export function quicklyAirtimeCatalogue(): BillerItem[] {
  if (!quicklyConfigured()) return [];
  return Object.keys(QUICKLY_NETWORK_IDS).map((net, i) => ({
    id: 910000 + i,
    biller_code: net,
    item_code: "airtime",
    name: `${NETWORK_NAMES[net]} Airtime`,
    biller_name: NETWORK_NAMES[net],
    short_name: NETWORK_NAMES[net],
    amount: 0,
    fee: 0,
    country: "NG",
    is_airtime: true,
    label_name: `${NETWORK_NAMES[net]} Airtime`,
  }) as BillerItem);
}

/**
 * What QuicklySIM may sell to customers. Airtime always, data only when BILLS_DATA_PROVIDER=quicklysim.
 * Otherwise SMEPlug keeps data, and QuicklySIM data plans must not be listed or accepted.
 */
export async function quicklyCatalogue(): Promise<BillerItem[]> {
  const dataOnQuickly = (process.env.BILLS_DATA_PROVIDER ?? "").trim().toLowerCase() === "quicklysim";
  if (!dataOnQuickly) return quicklyAirtimeCatalogue();
  return [...quicklyAirtimeCatalogue(), ...(await quicklyDataCatalogue())];
}

/** Our QuicklySIM wallet balance (GET /topupmate/api/user). Throws if it can't be read. */
export async function quicklyBalance(): Promise<number> {
  if (!quicklyConfigured()) throw new FlwError("QUICKLYSIM_API_KEY isn't set");
  let res: Response;
  try {
    res = await fetch(`${base()}/topupmate/api/user`, {
      method: "GET",
      headers: { Authorization: `Token ${apiKey()}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch {
    throw new FlwError("QuicklySIM balance unavailable (no answer)");
  }
  const body: any = await res.json().catch(() => null);
  const v = Number(String(body?.balance ?? "").replace(/,/g, ""));
  if (!res.ok || !Number.isFinite(v)) throw new FlwError(`QuicklySIM balance unavailable (HTTP ${res.status})`, body);
  return v;
}

/** The customer price for one QuicklySIM data item, or null if it isn't on sale. */
export async function quicklyItemSellPrice(itemCode: string): Promise<number | null> {
  const m = /^qsim:(\d+)$/.exec(String(itemCode));
  if (!m) return null;
  const p = (await plans()).find((x) => x.id === Number(m[1]));
  return p ? customerPrice(itemCode, p.price, "data_quicklysim") : null;
}

function notVended(message: string, raw?: unknown): FlwError {
  const e = new FlwError(message, raw);
  e.notVended = true;
  return e;
}

async function quicklyCall(body: Record<string, unknown>, path: string = "/topupmate/api/data"): Promise<{ http: number; body: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${base()}${path}`, {
      method: "POST",
      headers: { Authorization: `Token ${apiKey()}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      cache: "no-store",
    });
  } catch {
    clearTimeout(timer);
    throw new FlwError("QuicklySIM did not answer in time; the outcome is unknown", null);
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
export async function quicklyVendData(params: {
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!quicklyConfigured()) throw notVended("QuicklySIM isn't configured, so nothing was bought.");
  const m = /^qsim:(\d+)$/.exec(String(params.itemCode));
  const plan = m ? (await plans()).find((x) => x.id === Number(m[1])) : undefined;
  if (!plan) throw notVended("Unknown QuicklySIM data plan");
  if (customerPrice(params.itemCode, plan.price, "data_quicklysim") !== Math.round(params.amountLocal)) {
    throw notVended("That data plan's price has changed or it is no longer on sale, so nothing was bought.");
  }
  const phone = toLocalPhone(params.identifier);
  if (!phone) throw notVended("The phone number for this data vend isn't a valid Nigerian mobile");

  const r = await quicklyCall({
    network: QUICKLY_NETWORK_IDS[plan.net],
    mobile_number: phone,
    plan: plan.id,
    ref: params.reference,
    ported_number: false,
  });
  const st = String(r.body?.status ?? "").toLowerCase();
  const msg = String(r.body?.true_response ?? r.body?.message ?? "");
  if (r.http >= 200 && r.http < 300 && (st === "success" || st === "successful")) {
    return { amount: params.amountLocal, flw_ref: params.reference, tx_ref: params.reference, reference: params.reference, extra: null };
  }
  const clearlyRejected =
    (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) || st === "fail" || st === "failed";
  if (clearlyRejected) {
    throw notVended(`QuicklySIM rejected the data purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, r.body);
  }
  throw new FlwError(`QuicklySIM data outcome unclear (HTTP ${r.http})`, r.body);
}

// ───────────────────────── airtime (Topupmate) ─────────────────────────
// POST /topupmate/api/airtime takes network "1".."4", mobile_number, amount (string), airtime_type.
// It has no request-id, so a retry could buy twice: we never retry it. Anything unclear goes to review.

export const QUICKLY_AIRTIME_MIN = 50; // naira; the QuicklySIM docs set this minimum on their airtime endpoint

/** Buy airtime for a Nigerian mobile. Throws notVended only on a clean rejection or when nothing was sent. */
export async function quicklyVendAirtime(params: {
  billerCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!quicklyConfigured()) throw notVended("QuicklySIM isn't configured, so nothing was bought.");
  const net = QUICKLY_NETWORK_IDS[String(params.billerCode).toUpperCase()];
  if (!net) throw notVended(`QuicklySIM has no network ID for ${params.billerCode}`);
  const amount = Math.round(params.amountLocal);
  if (!Number.isFinite(amount) || amount < QUICKLY_AIRTIME_MIN) {
    throw notVended(`Airtime must be at least ₦${QUICKLY_AIRTIME_MIN}, so nothing was bought.`);
  }
  const phone = toLocalPhone(params.identifier);
  if (!phone) throw notVended("The phone number for this airtime vend isn't a valid Nigerian mobile");

  const r = await quicklyCall(
    { network: net, mobile_number: phone, amount: String(amount), airtime_type: "VTU", ported_number: false },
    "/topupmate/api/airtime",
  );
  const st = String(r.body?.status ?? "").toLowerCase();
  const msg = String(r.body?.true_response ?? r.body?.message ?? "");
  if (r.http >= 200 && r.http < 300 && (st === "success" || st === "successful")) {
    return { amount, flw_ref: params.reference, tx_ref: params.reference, reference: params.reference, extra: null };
  }
  const clearlyRejected =
    (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) || st === "fail" || st === "failed";
  if (clearlyRejected) {
    throw notVended(`QuicklySIM rejected the airtime purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, r.body);
  }
  throw new FlwError(`QuicklySIM airtime outcome unclear (HTTP ${r.http})`, r.body);
}

/** One entry point for QuicklySIM vends: airtime or a data plan, by item code. */
export function quicklyVend(params: {
  billerCode: string;
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  return params.itemCode === "airtime" ? quicklyVendAirtime(params) : quicklyVendData(params);
}
