// SMEPlug client (smeplug.ng) for airtime, using the documented v1 API.
//
// Documented endpoints used here:
//   GET  /api/v1/account/balance          → { balance }
//   POST /api/v1/airtime/purchase         → { status: true, data: { reference, msg } }
//   GET  /api/v1/transactions/{reference} → { status, reference, customer_reference, ... }
//
// Safety rules (same idea as paybeta.ts):
//   - Only a clean, documented rejection is "not vended" (safe to refund).
//   - Timeouts, 5xx and unreadable answers are ambiguous: the money may have moved,
//     so they are NOT refundable and go to review.
//   - The requery never reports "not_found"; a missing record is treated as pending.
//
// Config (Vercel): SMEPLUG_API_KEY (secret key, sent as Bearer), optional SMEPLUG_BASE.

import { rule, customerPrice, noteWallet } from "@/lib/pricing-rules";
import { FlwError } from "@/lib/flutterwave";
import { alertFounder } from "@/lib/alerts";
import { toLocalPhone } from "@/lib/vtpass";

const base = () => (process.env.SMEPLUG_BASE ?? "https://smeplug.ng").trim().replace(/\/+$/, "");
const apiKey = () => (process.env.SMEPLUG_API_KEY ?? "").trim();

export const smeplugConfigured = () => !!apiKey();

/** Network IDs from GET /api/v1/networks: 1 MTN, 2 Airtel, 3 9Mobile, 4 Glo. */
export const SME_NETWORK_IDS = { MTN: 1, AIRTEL: 2, "9MOBILE": 3, GLO: 4 } as const;

/** Map one of our airtime biller codes/names to a SMEPlug network ID, or null if unknown. */
export function smeNetworkFor(billerCode: string, billerName: string, itemCode = ""): number | null {
  const s = `${billerCode} ${billerName} ${itemCode}`.toUpperCase();
  if (/\bMTN\b/.test(s)) return SME_NETWORK_IDS.MTN;
  if (/\bAIRTEL\b/.test(s)) return SME_NETWORK_IDS.AIRTEL;
  if (/\b9MOBILE\b|\bETISALAT\b/.test(s)) return SME_NETWORK_IDS["9MOBILE"];
  if (/\bGLO\b/.test(s)) return SME_NETWORK_IDS.GLO;
  return null;
}

/** Our order reference sent as SMEPlug's customer_reference: "SME" + the order UUID without dashes. */
export function smeReference(orderId: string): string {
  return `SME${orderId.replace(/-/g, "").toLowerCase()}`;
}

export function isSmeReference(ref: string): boolean {
  return /^SME[0-9a-f]{32}$/i.test(ref);
}

function notVended(message: string, raw?: unknown): FlwError {
  const e = new FlwError(message, raw);
  e.notVended = true;
  return e;
}

async function smeCall(
  path: string,
  opts: { method: "GET" | "POST"; body?: Record<string, unknown>; timeoutMs?: number } = { method: "GET" },
): Promise<{ http: number; body: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 30000);
  let res: Response;
  try {
    res = await fetch(`${base()}${path}`, {
      method: opts.method,
      headers: {
        Authorization: `Bearer ${apiKey()}`,
        Accept: "application/json",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      signal: ctrl.signal,
    });
  } catch (e: any) {
    // Timeout or network drop: we cannot tell whether SMEPlug processed it. Never refundable.
    const why = e?.name === "AbortError" ? "timed out" : "network error";
    console.error(`[smeplug] ${opts.method} ${path} -> ${why}: ${String(e?.message ?? e)}`);
    throw new FlwError(`SMEPlug did not respond (${why}); the vend outcome is unknown`);
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { http: res.status, body };
}

/** Wallet balance in naira, used to refuse a sale before money moves. */
export async function smeBalance(): Promise<number> {
  const r = await smeCall("/api/v1/account/balance", { method: "GET" });
  const n = Number(r.body?.balance);
  if (r.http < 200 || r.http >= 300 || !Number.isFinite(n)) {
    throw new FlwError(`SMEPlug balance unavailable (HTTP ${r.http})`, r.body);
  }
  return n;
}

export interface SmeAirtimeResult {
  reference: string; // SMEPlug's own reference
  msg: string;
}

/**
 * Buy airtime. Throws notVended only on a clear rejection; anything unclear is a plain error
 * (which the order pipeline routes to review, never to an automatic refund).
 */
export async function smeBuyAirtime(params: {
  networkId: number;
  phone: string;
  amount: number;
  reference: string; // our customer_reference
}): Promise<SmeAirtimeResult> {
  const phone = toLocalPhone(params.phone);
  if (!phone) throw notVended("The phone number for this SMEPlug airtime vend isn't a valid Nigerian mobile");

  const r = await smeCall("/api/v1/airtime/purchase", {
    method: "POST",
    body: {
      network_id: params.networkId,
      phone,
      amount: Math.round(params.amount),
      customer_reference: params.reference,
    },
  });
  const msg = String(r.body?.data?.msg ?? r.body?.message ?? "");

  if (r.http >= 200 && r.http < 300 && r.body?.status === true && r.body?.data?.reference) {
    return { reference: String(r.body.data.reference), msg };
  }
  // 4xx (other than timeout/rate-limit) and an explicit status:false are clean rejections: nothing bought.
  if (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) {
    throw notVended(`SMEPlug rejected the airtime purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, r.body);
  }
  if (r.body?.status === false) {
    throw notVended(`SMEPlug rejected the airtime purchase${msg ? `: ${msg}` : ""}`, r.body);
  }
  // 5xx, 408, 429, or a 2xx we cannot read: the money may have moved. Not refundable.
  throw new FlwError(`SMEPlug airtime outcome unclear (HTTP ${r.http})`, r.body);
}

export interface SmeStatus {
  found: boolean;
  state: "success" | "failed" | "pending";
  detail: string;
}

/**
 * Requery a purchase by our customer_reference. Only an explicit failure is reported as failed.
 * A missing record or any unrecognised answer is pending, so nothing is refunded on a guess.
 */
export async function smeStatus(customerReference: string): Promise<SmeStatus> {
  const r = await smeCall(`/api/v1/transactions/${encodeURIComponent(customerReference)}`, { method: "GET" });
  if (r.http === 404) return { found: false, state: "pending", detail: "no SMEPlug record yet" };
  if (r.http < 200 || r.http >= 300) return { found: true, state: "pending", detail: `HTTP ${r.http}` };
  const st = String(r.body?.status ?? "").toLowerCase();
  if (st === "success" || st === "successful" || st === "completed") return { found: true, state: "success", detail: st };
  if (st.includes("fail")) return { found: true, state: "failed", detail: st };
  return { found: true, state: "pending", detail: st || "unknown" };
}

// ───────────────────────── bills-provider adapter (airtime only) ─────────────────────────
// SMEPlug is wired in as a provider for AIRTIME only. Data needs plan IDs mapped to our catalogue,
// which is not built yet, so SMEPlug never lists data and failover can't pick it for a data order.

import type { BillerItem, ValidateResult, BillPaymentResult } from "@/lib/flutterwave";

const SME_AIRTIME_NETWORKS: { biller_code: string; biller_name: string }[] = [
  { biller_code: "MTN", biller_name: "MTN" },
  { biller_code: "AIRTEL", biller_name: "Airtel" },
  { biller_code: "9MOBILE", biller_name: "9mobile" },
  { biller_code: "GLO", biller_name: "Glo" },
];

/** Airtime products SMEPlug can sell (variable amount, so price 0 = any amount). */
export function smeCatalogue(): BillerItem[] {
  return SME_AIRTIME_NETWORKS.map((n, i) => ({
    id: 900000 + i,
    biller_code: n.biller_code,
    item_code: "airtime",
    name: `${n.biller_name} Airtime`,
    biller_name: n.biller_name,
    short_name: n.biller_name,
    amount: 0,
    fee: 0,
    country: "NG",
    is_airtime: true,
    label_name: `${n.biller_name} Airtime`,
  }));
}

/** Airtime needs no customer lookup at SMEPlug, so the number is accepted as entered (checked on vend). */
export function smeValidate(identifier: string): ValidateResult {
  return { response_code: "00", response_message: "Not verified", name: null, customer: identifier, minimum: 0, maximum: 0, fee: 0 };
}

/** Vend one airtime order. Only a clean rejection throws notVended (refundable); anything unclear does not. */
export async function smeVend(params: {
  billerCode: string;
  billerName: string;
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (isSmeDataItem(params.itemCode)) return smeVendData(params);
  if (params.itemCode !== "airtime") throw notVended("SMEPlug only sells airtime and data through Nolgic");
  const networkId = smeNetworkFor(params.billerCode, params.billerName, params.itemCode);
  if (!networkId) throw notVended(`SMEPlug has no network mapping for ${params.billerName} (${params.billerCode})`);
  const r = await smeBuyAirtime({
    networkId,
    phone: params.identifier,
    amount: params.amountLocal,
    reference: params.reference,
  });
  return {
    amount: params.amountLocal,
    flw_ref: r.reference,
    tx_ref: params.reference,
    reference: params.reference,
    extra: null,
  };
}

// ───────────────────────── data plans (live) ─────────────────────────
// Plans come from GET /api/v1/data/plans, so a price set in the SMEPlug dashboard reaches the site
// within the cache window. Only plans with a wallet price (price > 0) are sold.
// Item code: "data:<network_id>:<plan_id>". Price = wallet price in naira (fixed, checked at checkout).

// Our margin on data plans, built into the price (no separate fee line shown to the customer).
// Sell price = SMEPlug wallet price + pct% of it, never less than DATA_MARKUP_MIN or more than DATA_MARKUP_MAX.
export const DATA_MARKUP_PCT = 4;
export const DATA_MARKUP_MIN = 150;    // naira
export const DATA_MARKUP_MAX = 1500;   // naira

/** What the customer pays for a data plan that costs `walletPrice`. `ruleKey` picks the provider's rule (pricing-settings.ts). */
export function sellPrice(walletPrice: number, ruleKey: string = "data_smeplug"): number {
  const r = rule(ruleKey);
  const markup = Math.min(r.max, Math.max(r.min, walletPrice * r.pct / 100));
  return Math.round(walletPrice + markup);
}

/**
 * SMEPlug's plan names can carry its own wallet price (e.g. "1GB ₦350", "1GB (N350)", "1GB - 350").
 * The customer must only see our sell price, so any price text is removed from the name here.
 */
export function cleanPlanName(raw: string): string {
  return raw
    .replace(/\(\s*(?:₦|NGN|N)\s?[\d,.]+\s*\)/gi, "")   // (₦350) or (N350)
    .replace(/(?:₦|NGN|N)\s?[\d,.]+/gi, "")                 // ₦350, N 350, NGN350
    .replace(/\s*[-–|:]\s*[\d,.]+\s*$/, "")                // trailing "- 350"
    .replace(/\s*[-–|:•]\s*$/, "")                          // leftover separator
    .replace(/\s{2,}/g, " ")
    .trim() || "Plan";
}

const DATA_CACHE_MS = 5 * 60 * 1000;
let dataCache: { at: number; items: BillerItem[] } | null = null;
const NETWORK_BY_ID: Record<string, { biller_code: string; biller_name: string }> = {
  "1": { biller_code: "MTN", biller_name: "MTN" },
  "2": { biller_code: "AIRTEL", biller_name: "Airtel" },
  "3": { biller_code: "9MOBILE", biller_name: "9mobile" },
  "4": { biller_code: "GLO", biller_name: "Glo" },
};

export const isSmeDataItem = (itemCode: string): boolean => String(itemCode).startsWith("data:");

export function parseSmeDataItem(itemCode: string): { networkId: number; planId: string } | null {
  const m = /^data:(\d+):(.+)$/.exec(String(itemCode));
  return m ? { networkId: Number(m[1]), planId: m[2] } : null;
}

/** Live data plans with a wallet price. Throws if SMEPlug can't be read, so the site shows airtime only. */
export async function smeDataCatalogue(): Promise<BillerItem[]> {
  if (dataCache && Date.now() - dataCache.at < DATA_CACHE_MS) return dataCache.items;
  const r = await smeCall("/api/v1/data/plans", { method: "GET" });
  const groups = r.body?.data;
  if (r.http < 200 || r.http >= 300 || r.body?.status !== true || !groups || typeof groups !== "object") {
    throw new FlwError(`SMEPlug data plans unavailable (HTTP ${r.http})`, r.body);
  }
  const items: BillerItem[] = [];
  for (const [netId, plans] of Object.entries<any>(groups)) {
    const net = NETWORK_BY_ID[netId];
    if (!net || !Array.isArray(plans)) continue;
    for (const p of plans) {
      const price = Number(p?.price);
      if (!p?.id || !Number.isFinite(price) || price <= 0) continue; // 0 = not on wallet
      const itemCode = `data:${netId}:${String(p.id)}`;
      noteWallet(itemCode, price);
      items.push({
        id: 700000 + items.length,
        biller_code: net.biller_code,
        item_code: itemCode,
        name: `${cleanPlanName(String(p.name ?? "Plan"))} (Data)`, // the site files items under Data by matching the name
        biller_name: net.biller_name,
        short_name: net.biller_name,
        amount: customerPrice(itemCode, price, "data_smeplug"),
        fee: 0,
        country: "NG",
        is_airtime: false,
        label_name: "Phone number",
      } as BillerItem);
    }
  }
  dataCache = { at: Date.now(), items };
  warnMissingNetworks(items);
  return items;
}

// Alert the founder when a network has no live data plans, so a missing network is noticed before customers see it.
// Checked on each fresh read, but at most one alert per network per hour.
const lastNetworkAlert: Record<string, number> = {};
function warnMissingNetworks(items: BillerItem[]) {
  for (const net of Object.values(NETWORK_BY_ID)) {
    const count = items.filter((i) => i.biller_code === net.biller_code).length;
    if (count > 0) continue;
    const now = Date.now();
    if (lastNetworkAlert[net.biller_code] && now - lastNetworkAlert[net.biller_code] < 60 * 60 * 1000) continue;
    lastNetworkAlert[net.biller_code] = now;
    alertFounder(
      `No live data plans for ${net.biller_name}`,
      `SMEPlug returned no data plans with a wallet price for ${net.biller_name}. Check the plans and their wallet prices on the SMEPlug dashboard.`
    ).catch(() => undefined);
  }
}

/** Airtime (fixed list) plus live data plans. Data is omitted if SMEPlug can't be read right now. */
export async function smeCatalogueLive(): Promise<BillerItem[]> {
  const data = await smeDataCatalogue().catch(() => [] as BillerItem[]);
  return [...smeCatalogue(), ...data];
}

/** The live wallet price for one data item, or null if it isn't on sale. */
export async function smeDataPrice(itemCode: string): Promise<number | null> {
  const it = (await smeDataCatalogue()).find((x) => x.item_code === itemCode);
  return it ? Number(it.amount) : null;
}

/** Buy a data plan. Same refund rules as airtime: only a clean rejection is notVended. */
export async function smeBuyData(params: { networkId: number; planId: string; phone: string; reference: string }): Promise<SmeAirtimeResult> {
  const phone = toLocalPhone(params.phone);
  if (!phone) throw notVended("The phone number for this SMEPlug data vend isn't a valid Nigerian mobile");
  const planId = /^\d+$/.test(params.planId) ? Number(params.planId) : params.planId;
  const r = await smeCall("/api/v1/data/purchase", {
    method: "POST",
    body: { network_id: params.networkId, plan_id: planId, phone, customer_reference: params.reference },
  });
  const msg = String(r.body?.data?.msg ?? r.body?.message ?? "");
  if (r.http >= 200 && r.http < 300 && r.body?.status === true && r.body?.data?.reference) {
    return { reference: String(r.body.data.reference), msg };
  }
  if (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) {
    throw notVended(`SMEPlug rejected the data purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, r.body);
  }
  if (r.body?.status === false) {
    throw notVended(`SMEPlug rejected the data purchase${msg ? `: ${msg}` : ""}`, r.body);
  }
  throw new FlwError(`SMEPlug data outcome unclear (HTTP ${r.http})`, r.body);
}

export async function smeVendData(params: {
  itemCode: string; identifier: string; amountLocal: number; reference: string;
}): Promise<BillPaymentResult> {
  const parsed = parseSmeDataItem(params.itemCode);
  if (!parsed) throw notVended("Unknown SMEPlug data plan");
  const live = await smeDataPrice(params.itemCode);
  if (live === null || Math.round(live) !== Math.round(params.amountLocal)) {
    throw notVended("That data plan's price has changed or it is no longer on sale, so nothing was bought.");
  }
  const r = await smeBuyData({ networkId: parsed.networkId, planId: parsed.planId, phone: params.identifier, reference: params.reference });
  return { amount: params.amountLocal, flw_ref: r.reference, tx_ref: params.reference, reference: params.reference, extra: null };
}

/**
 * What SMEPlug debited from our wallet for one airtime purchase (its transaction "Amount"),
 * read from the transaction record by our customer_reference. Null if SMEPlug can't confirm it
 * as a successful purchase, so callers fall back to the estimate rather than guess.
 */
export async function smeDebitedNgn(customerReference: string): Promise<number | null> {
  if (!smeplugConfigured()) return null;
  const r = await smeCall(`/api/v1/transactions/${encodeURIComponent(customerReference)}`, { method: "GET" });
  if (r.http < 200 || r.http >= 300) return null;
  const d = r.body?.data ?? r.body ?? {};
  const st = String(d.status ?? r.body?.status ?? "").toLowerCase();
  if (!(st === "success" || st === "successful" || st === "completed")) return null;
  const raw = d.amount ?? d.debit_amount ?? d.charged_amount;
  const v = Number(String(raw ?? "").replace(/,/g, ""));
  return Number.isFinite(v) && v > 0 ? v : null;
}
