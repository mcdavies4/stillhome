// src/lib/bills.ts
// One door for "the bills provider" (catalogue, lookup, vend, status, wallet).
// BILLS_PROVIDER=vtpass or =paybeta switches Nolgic to that provider; anything else
// (or unset) keeps Flutterwave, so deploying this file changes nothing until you flip it.
//
// Order references identify their provider by shape, so status checks, the
// admin re-check and the daily reconcile keep working for old orders after a
// switch:  "NOLGIC-<uuid>" = Flutterwave,  "<12 digits><uuid>" = VTpass,
//          "PB<32 hex>" = Paybeta.

import { loadPricingRules } from "@/lib/pricing-settings";
import * as flw from "@/lib/flutterwave";
import * as vtp from "@/lib/vtpass";
import * as pb from "@/lib/paybeta";
import * as sme from "@/lib/smeplug";
import * as asn from "@/lib/autosync";
import * as lgt from "@/lib/legitdataway";
import * as lbl from "@/lib/legitdataway-bills";
import * as lgtv from "@/lib/legitdataway-tv";
import * as qsm from "@/lib/quicklysim";
import * as plg from "@/lib/plugng-bills";

export { FlwError } from "@/lib/flutterwave";
export type { BillerItem, ValidateResult, BillPaymentResult } from "@/lib/flutterwave";

/** "legitdataway" is data-only. "quicklysim" sells airtime and data; it is used for airtime only through BILLS_PROVIDER_AIRTIME. */
export type BillsProviderName = "flutterwave" | "vtpass" | "paybeta" | "smeplug" | "autosync" | "legitdataway" | "legitbills" | "quicklysim" | "plugng";

/**
 * Which provider sells data plans. BILLS_DATA_PROVIDER=legitdataway or =quicklysim switches data to that
 * provider; anything else (or unset) keeps SMEPlug. All stay configured, so flipping this needs no code change.
 * Airtime and electricity routing are not affected.
 */
export function dataProvider(): "smeplug" | "legitdataway" | "quicklysim" {
  const v = (process.env.BILLS_DATA_PROVIDER ?? "").trim().toLowerCase();
  return v === "legitdataway" ? "legitdataway" : v === "quicklysim" ? "quicklysim" : "smeplug";
}

/** SMEPlug airtime, plus SMEPlug data only while SMEPlug is the data provider. */
async function smeCatalogueFor(): Promise<flw.BillerItem[]> {
  const airtime = sme.smeCatalogue();
  if (dataProvider() !== "smeplug") return airtime;
  const data = await sme.smeDataCatalogue().catch(() => [] as flw.BillerItem[]);
  return [...airtime, ...data];
}

export function activeProvider(): BillsProviderName {
  const v = (process.env.BILLS_PROVIDER ?? "").trim().toLowerCase();
  return v === "vtpass" ? "vtpass" : v === "paybeta" ? "paybeta" : v === "smeplug" ? "smeplug" : v === "autosync" ? "autosync" : "flutterwave";
}

const PROVIDER_NAMES: BillsProviderName[] = ["flutterwave", "vtpass", "paybeta", "smeplug", "autosync", "legitbills", "plugng", "quicklysim"];
const TV_BILLER_CODES = new Set(["dstv", "gotv", "showmax", "startimes"]);

function routeEnv(name: string): BillsProviderName | null {
  const v = (process.env[name] ?? "").trim().toLowerCase();
  return PROVIDER_NAMES.find((x) => x === v) ?? null;
}

/**
 * Which provider sells this product. Optional per-category overrides:
 *   BILLS_PROVIDER_AIRTIME      airtime (SMEPlug, or quicklysim). Data stays on BILLS_DATA_PROVIDER (SMEPlug by default).
 *   BILLS_PROVIDER_ELECTRICITY  the 12 DISCOs (AutoSyncNG)
 *   BILLS_PROVIDER_TV           DSTV, GOtv, Showmax, StarTimes (AutoSyncNG, once its TV catalogue is built)
 * Unset, or a product outside these groups, uses BILLS_PROVIDER as before.
 */
export function providerForBiller(billerCode: string, itemCode: string = ""): BillsProviderName {
  const code = String(billerCode ?? "").trim().toLowerCase();
  // JAMB / WAEC / NECO / NABTEB PINs exist only on Paybeta's education API. Route them there whatever BILLS_PROVIDER says,
  // so an airtime or electricity provider change can never send an exam PIN order to a provider that cannot sell it.
  if (pb.isExamService(code)) return "paybeta";
  if (lgt.isLegitDataItem(itemCode)) return "legitdataway";
  if (qsm.isQuicklyDataItem(itemCode)) return "quicklysim";
  if (asn.AUTOSYNC_DISCO_IDS[code]) {
    const r = routeEnv("BILLS_PROVIDER_ELECTRICITY");
    // Legitdataway only sells the DISCOs it documents; any other DISCO stays on the active provider.
    if (r === "legitbills") return lbl.legitBillsSupports(code) ? r : activeProvider();
    if (r === "plugng") return plg.plugngSupports(code) ? r : activeProvider();
    return r ?? activeProvider();
  }
  if (TV_BILLER_CODES.has(code)) {
    // The AutoSyncNG renewal (balance paid, no package) stays on AutoSyncNG whatever the TV packages use.
    if (itemCode === "renew") return "autosync";
    const r = routeEnv("BILLS_PROVIDER_TV");
    if (r === "legitbills") return lgtv.legitTvSupports(code) ? r : activeProvider();
    if (r === "plugng") return plg.plugngCableSupports(code) ? r : activeProvider();
    return r ?? activeProvider();
  }
  // Internet (Spectranet, Smile) goes to Plug.ng only when BILLS_PROVIDER_INTERNET says so.
  if (plg.plugngInternetSupports(code)) return routeEnv("BILLS_PROVIDER_INTERNET") === "plugng" ? "plugng" : activeProvider();
  // Airtime follows BILLS_PROVIDER_AIRTIME. SMEPlug data stays on SMEPlug, whatever airtime uses.
  if (sme.isSmeDataItem(itemCode)) return "smeplug";
  if (itemCode === "airtime") return routeEnv("BILLS_PROVIDER_AIRTIME") ?? activeProvider();
  return activeProvider();
}

export const providerLabel = (p: BillsProviderName = activeProvider()) =>
  p === "vtpass" ? "VTpass" : p === "paybeta" ? "Paybeta" : p === "smeplug" ? "SMEPlug" : p === "autosync" ? "AutoSyncNG" : p === "legitdataway" || p === "legitbills" ? "Legitdataway" : p === "quicklysim" ? "QuicklySIM" : p === "plugng" ? "Plug.ng" : "Flutterwave";

/** Legitdataway (legitbills) routes electricity and TV through one provider name; these pick the right client. */
function legitbillsValidate(identifier: string, billerCode: string, itemCode: string): Promise<flw.ValidateResult> {
  return TV_BILLER_CODES.has(String(billerCode).toLowerCase())
    ? lgtv.legitValidateTv(identifier, billerCode)
    : lbl.legitValidateElectricity(identifier, billerCode, itemCode);
}
function legitbillsVend(params: Parameters<typeof lbl.legitVendElectricity>[0]): Promise<flw.BillPaymentResult> {
  return TV_BILLER_CODES.has(String(params.billerCode).toLowerCase())
    ? lgtv.legitVendTv(params)
    : lbl.legitVendElectricity(params);
}
function legitbillsCatalogue(): flw.BillerItem[] {
  return [...lbl.legitElectricityCatalogue(asn.AUTOSYNC_DISCO_IDS), ...lgtv.legitTvCatalogue()];
}

const plugngValidate = (identifier: string, billerCode: string): Promise<flw.ValidateResult> =>
  plg.plugngInternetSupports(String(billerCode).toLowerCase())
    ? plg.plugngValidateInternet(identifier, String(billerCode).toLowerCase())
    : TV_BILLER_CODES.has(String(billerCode).toLowerCase())
      ? plg.plugngValidateCable(identifier, billerCode)
      : plg.plugngValidateElectricity(identifier, billerCode);

export function providerForReference(ref: string): BillsProviderName {
  if (lgt.isLegitReference(ref)) return "legitdataway";
  if (lbl.isLegitBillsReference(ref)) return "legitbills";
  if (plg.isPlugngReference(ref)) return "plugng";
  if (qsm.isQuicklyReference(ref)) return "quicklysim";
  if (pb.isPbReference(ref)) return "paybeta";
  if (sme.isSmeReference(ref)) return "smeplug";
  if (asn.isAutosyncReference(ref)) return "autosync";
  return vtp.isVtRequestId(ref) ? "vtpass" : "flutterwave";
}

/** True when vends are not real (Flutterwave TEST key, or a provider sandbox). */
export function billsTestMode(): boolean {
  const p = activeProvider();
  if (p === "vtpass") return vtp.vtpassIsSandbox();
  if (p === "paybeta") return pb.paybetaIsSandbox();
  if (p === "smeplug") return false; // SMEPlug publishes no sandbox
  if (p === "autosync") return false; // AutoSyncNG publishes no sandbox
  if (p === "legitdataway" || p === "legitbills") return false; // Legitdataway publishes no sandbox
  if (p === "quicklysim") return false; // QuicklySIM publishes no sandbox
  if (p === "plugng") return false; // Plug.ng sandbox is chosen with PLUGNG_BASE
  return (process.env.FLW_SECRET_KEY ?? "").startsWith("FLWSECK_TEST");
}

export function billsConfigured(): boolean {
  const p = activeProvider();
  if (p === "vtpass") return vtp.vtpassConfigured();
  if (p === "paybeta") return pb.paybetaConfigured();
  if (p === "smeplug") return sme.smeplugConfigured();
  if (p === "autosync") return asn.autosyncConfigured();
  if (p === "legitdataway" || p === "legitbills") return lgt.legitConfigured();
  if (p === "quicklysim") return qsm.quicklyConfigured();
  if (p === "plugng") return plg.plugngConfigured();
  return !!(process.env.FLW_SECRET_KEY ?? "").trim();
}

/**
 * Reference for this order's vend. An existing reference is reused (so a replayed
 * webhook can never create a second vend) as long as it belongs to the active provider.
 */
export function makeReference(orderId: string, existing?: unknown): string {
  const want = activeProvider();
  if (typeof existing === "string" && existing && providerForReference(existing) === want) return existing;
  if (want === "paybeta") return pb.pbReference(orderId);
  if (want === "smeplug") return sme.smeReference(orderId);
  if (want === "autosync") return asn.autosyncReference(orderId);
  if (want === "plugng") return plg.plugngReference(orderId);
  return want === "vtpass" ? vtp.vtRequestId(orderId) : `NOLGIC-${orderId}`;
}

// ───────────────────────── catalogue + lookup ─────────────────────────

/**
 * TV and electricity are paused ("coming soon"). Paused unless BILLS_TV_ELECTRICITY_LIVE=1 is set.
 * While paused they are hidden from the catalogue and refused at checkout.
 */
export const billsPaused = (): boolean => (process.env.BILLS_TV_ELECTRICITY_LIVE ?? "").trim() !== "1";
const isPausedProduct = (billerCode: string): boolean => {
  const code = String(billerCode ?? "").trim().toLowerCase();
  return TV_BILLER_CODES.has(code) || !!asn.AUTOSYNC_DISCO_IDS[code];
};

export async function getBillCategories(country: string = "NG"): Promise<flw.BillerItem[]> {
  const all = await getBillCategoriesAll(country);
  return billsPaused() ? all.filter((it) => !isPausedProduct(it.biller_code)) : all;
}

async function getBillCategoriesAll(country: string = "NG"): Promise<flw.BillerItem[]> {
  const overrides = [routeEnv("BILLS_PROVIDER_AIRTIME"), routeEnv("BILLS_PROVIDER_ELECTRICITY"), routeEnv("BILLS_PROVIDER_TV")]
    .filter((x): x is BillsProviderName => x !== null);
  const dataSide = dataProvider();
  const dataExtra: BillsProviderName[] = dataSide !== "smeplug" ? [dataSide] : [];
  if (overrides.length > 0 || dataExtra.length > 0) {
    // Per-category routing: each provider's catalogue contributes only the products routed to it.
    // TV renewals stay on AutoSyncNG, so its catalogue is read even when TV packages go elsewhere.
    const tvRenewal: BillsProviderName[] = routeEnv("BILLS_PROVIDER_TV") === "legitbills" ? ["autosync"] : [];
    const provs = Array.from(new Set<BillsProviderName>([activeProvider(), ...overrides, ...dataExtra, ...tvRenewal]));
    const lists = await Promise.all(provs.map((x) => catalogueOf(x, country).catch(() => [] as flw.BillerItem[])));
    return provs.flatMap((x, i) => lists[i].filter((it) => providerForBiller(it.biller_code, it.item_code) === x));
  }
  const p = activeProvider();
  if (p === "vtpass") return country.toUpperCase() === "NG" ? vtp.vtGetBillCategories() : [];
  if (p === "paybeta") return country.toUpperCase() === "NG" ? pb.pbGetBillCategories() : [];
  if (p === "smeplug") return country.toUpperCase() === "NG" ? smeCatalogueFor() : [];
  if (p === "autosync") return country.toUpperCase() === "NG" ? [...asn.autosyncCatalogue(), ...asn.autosyncTvCatalogue()] : [];
  return flw.getBillCategories(country);
}

export async function validateCustomer(
  itemCode: string,
  billerCode: string,
  identifier: string
): Promise<flw.ValidateResult> {
  const p = providerForBiller(billerCode, itemCode);
  if (p === "plugng") return plugngValidate(identifier, billerCode);
  if (p === "vtpass") return vtp.vtValidate(itemCode, billerCode, identifier);
  if (p === "paybeta") return pb.pbValidate(itemCode, billerCode, identifier);
  if (p === "smeplug") return sme.smeValidate(identifier);
  if (p === "legitdataway") return sme.smeValidate(identifier); // data plans need only a valid mobile number
  if (p === "legitbills") return legitbillsValidate(identifier, billerCode, itemCode);
  if (p === "quicklysim") return sme.smeValidate(identifier); // data plans need only a valid mobile number
  if (p === "autosync") return asn.autosyncValidateAny(identifier, billerCode, itemCode);
  return flw.validateCustomer(itemCode, billerCode, identifier);
}

// ───────────────────────── purchase rules ─────────────────────────

/** `item` is the provider's own catalogue entry for the product (not set for Flutterwave). */
export type PurchaseCheck = { ok: true; item?: { biller_code: string; item_code: string; biller_name: string; name: string; short_name?: string; is_airtime?: boolean } } | { ok: false; error: string };

/**
 * Re-checks, on the server and BEFORE any payment is taken, that this product exists, that fixed-price
 * plans are bought at their catalogue price, and that variable amounts respect the provider's min/max.
 * (VTpass ignores the amount on data/TV plans and charges the plan price, so the browser must never be trusted.)
 * Flutterwave keeps its existing behaviour (it validates amounts itself).
 */
export async function checkPurchase(billerCode: string, itemCode: string, amountLocal: number): Promise<PurchaseCheck> {
  if (billsPaused() && isPausedProduct(billerCode)) return { ok: false, error: "TV and electricity are coming soon." };
  await loadPricingRules(); // quote and charge use the same saved rules
  const prov = providerForBiller(billerCode, itemCode);
  if (prov === "flutterwave") return { ok: true };
  if (prov === "smeplug" || prov === "autosync" || prov === "legitdataway" || prov === "legitbills" || prov === "quicklysim" || prov === "plugng") {
    // Fixed catalogue for these providers (the VTpass/Paybeta lookup does not apply to them).
    const cat = prov === "smeplug" ? await smeCatalogueFor()
      : prov === "legitdataway" ? lgt.legitDataCatalogue()
      : prov === "legitbills" ? legitbillsCatalogue()
      : prov === "plugng" ? await plg.plugngCatalogueAll(asn.AUTOSYNC_DISCO_IDS)
      : prov === "quicklysim" ? await qsm.quicklyCatalogue().catch(() => [] as flw.BillerItem[])
      : [...asn.autosyncCatalogue(), ...asn.autosyncTvCatalogue()];
    const it = cat.find((c) => c.biller_code === billerCode && c.item_code === itemCode);
    if (!it) return { ok: false, error: "That plan isn't available right now — please pick it again." };
    // Fixed-price plans (SMEPlug data) must be bought at the live price; the browser amount is never trusted.
    if (Number(it.amount) > 0 && Math.round(Number(it.amount)) !== Math.round(Number(amountLocal))) {
      return { ok: false, error: "That plan's price has changed — please reload the page and try again." };
    }
    return { ok: true, item: { biller_code: it.biller_code, item_code: it.item_code, biller_name: it.biller_name, name: it.name, short_name: it.short_name, is_airtime: it.is_airtime } };
  }
  const { item, min, max } = prov === "paybeta"
    ? await pb.pbLookupItem(billerCode, itemCode)
    : await vtp.vtLookupItem(billerCode, itemCode);
  if (!item) return { ok: false, error: "That plan isn't available right now — please pick it again." };
  const amount = Math.round(Number(amountLocal));
  if (item.amount > 0) {
    if (amount !== Math.round(item.amount)) {
      return { ok: false, error: "That plan's price has changed — please reload the page and try again." };
    }
    return { ok: true, item };
  }
  const fmt = (n: number) => `₦${n.toLocaleString("en-NG")}`;
  if (min && amount < min) return { ok: false, error: `The minimum for this provider is ${fmt(min)}.` };
  if (max && amount > max) return { ok: false, error: `The maximum for this provider is ${fmt(max)}.` };
  return { ok: true, item };
}

// ───────────────────────── vend ─────────────────────────

export async function createBillPayment(params: {
  country?: string;
  identifier: string;
  amountLocal: number;
  billerName: string;
  itemCode: string;
  billerCode: string;
  reference: string;
  /** Recipient mobile — VTpass requires one on every vend; Flutterwave ignores it. */
  phone?: string | null;
}): Promise<flw.BillPaymentResult> {
  const p = providerForBiller(params.billerCode, params.itemCode);
  if (p === "plugng") return plg.plugngInternetSupports(String(params.billerCode).toLowerCase()) ? plg.plugngVendInternet(params) : TV_BILLER_CODES.has(String(params.billerCode).toLowerCase()) ? plg.plugngVendCable(params) : plg.plugngVendElectricity(params);
  if (p === "legitdataway") return lgt.legitVendData(params);
  if (p === "legitbills") return legitbillsVend(params);
  if (p === "quicklysim") return qsm.quicklyVend(params);
  if (p === "vtpass") return vtp.vtPay(params);
  if (p === "paybeta") return pb.pbPay(params);
  if (p === "smeplug") return sme.smeVend(params);
  if (p === "autosync") return asn.autosyncVendAny(params);
  return flw.createBillPayment(params);
}

// ───────────────────────── status ─────────────────────────

export type BillState = "success" | "failed" | "pending" | "not_found";
export interface BillStatus {
  provider: BillsProviderName;
  found: boolean;
  state: BillState;
  token: string | null;
  detail: string;
}

/**
 * Provider-neutral status of a vend, looked up on whichever provider made the reference.
 * Throws only when the provider can't be reached/understood (callers treat that as "unknown").
 */
export async function checkBillStatus(reference: string): Promise<BillStatus> {
  const provider = providerForReference(reference);
  if (provider === "plugng") {
    // Transaction Status is the one place a lost token can be recovered.
    const s = await plg.plugngStatus(reference);
    return { provider, found: s.found, state: s.state, token: s.token, detail: s.detail };
  }
  if (provider === "paybeta") {
    // No requery endpoint at Paybeta: this reads the webhook events we recorded (never "not_found").
    const s = await pb.pbStatus(reference);
    return { provider, found: s.found, state: s.state, token: s.token, detail: s.detail };
  }
  if (provider === "autosync") {
    // AutoSyncNG requery: only an explicit "failed" refunds; pending or unclear stays pending.
    const s = await asn.autosyncRequery(reference);
    const state: BillState = s.state === "successful" ? "success" : s.state === "failed" ? "failed" : "pending";
    return { provider, found: s.found, state, token: null, detail: s.detail };
  }
  if (provider === "quicklysim") {
    // No status endpoint in our QuicklySIM integration (webhooks only): never refund on silence.
    return { provider, found: true, state: "pending", token: null, detail: "QuicklySIM has no status check here; reviewed manually" };
  }
  if (provider === "legitdataway" || provider === "legitbills") {
    // No requery endpoint in our Legitdataway integration: never refund on silence, so it waits for a person.
    return { provider, found: true, state: "pending", token: null, detail: "Legitdataway has no status check here; reviewed manually" };
  }
  if (provider === "smeplug") {
    // SMEPlug requery: only an explicit failure refunds; anything unclear stays pending.
    const s = await sme.smeStatus(reference);
    return { provider, found: s.found, state: s.state, token: null, detail: s.detail };
  }
  if (provider === "vtpass") {
    const s = await vtp.vtStatus(reference);
    return { provider, found: s.found, state: s.state, token: s.token, detail: s.detail };
  }
  try {
    const r = await flw.getBillStatus(reference);
    const d = (r.data ?? {}) as Record<string, unknown>;
    const st = String(d.status ?? "").toLowerCase();
    const state: BillState =
      st.includes("success") || st.includes("completed") ? "success" : st.includes("fail") ? "failed" : "pending";
    const token = (d.extra as string | undefined) ?? (d.token as string | undefined) ?? null;
    return { provider, found: true, state, token: state === "success" ? token : null, detail: st || "unknown" };
  } catch (e) {
    const msg = e instanceof flw.FlwError ? e.message.toLowerCase() : "";
    if (msg.includes("not found") || msg.includes("no transaction") || msg.includes("404")) {
      return { provider, found: false, state: "not_found", token: null, detail: "not found" };
    }
    throw e;
  }
}

// ───────────────────────── wallet ─────────────────────────

export async function balanceOf(p: BillsProviderName, currency: string = "NGN"): Promise<number> {
  if (p === "quicklysim") return qsm.quicklyBalance();
  if (p === "legitdataway" || p === "legitbills") {
    // Live balance from the account endpoint; if that is not configured or fails, use the balance from the last purchase reply.
    try {
      return (await lgt.legitLiveBalance()).balance;
    } catch (e) {
      console.error("[legitdataway] live balance unavailable, using last purchase reply:", (e as any)?.message ?? e);
    }
    const last = await lgt.legitStoredBalance();
    if (!last) throw new flw.FlwError("Legitdataway balance not seen yet — it appears after the first data purchase");
    return last.balance;
  }
  if (p === "smeplug") return sme.smeBalance();
  if (p === "autosync") return asn.autosyncBalance();
  if (p === "plugng") return plg.plugngBalance();
  if (p === "vtpass" || p === "paybeta") {
    if (currency.toUpperCase() !== "NGN") throw new flw.FlwError(`${providerLabel(p)} wallet is NGN only`);
    return p === "vtpass" ? vtp.vtBalance() : pb.pbBalance();
  }
  return flw.getBalance(currency);
}

export async function getBalance(currency: string = "NGN"): Promise<number> {
  return balanceOf(activeProvider(), currency);
}

// ───────────────────────── failover ─────────────────────────
// An optional second provider, used ONLY when the first has definitely not delivered:
//   (a) its wallet can't fund the vend, so nothing was attempted, or
//   (b) it rejected the purchase request synchronously (notVended), so nothing was bought.
// Never used on a timeout or an unclear answer, because the first provider may still deliver and a
// second vend would then be a double delivery. Off unless BILLS_FAILOVER_PROVIDER names a different,
// configured provider.

const ALL_PROVIDERS: BillsProviderName[] = ["flutterwave", "vtpass", "paybeta", "smeplug", "autosync"];

export function providerConfigured(p: BillsProviderName): boolean {
  if (p === "vtpass") return vtp.vtpassConfigured();
  if (p === "paybeta") return pb.paybetaConfigured();
  if (p === "smeplug") return sme.smeplugConfigured();
  if (p === "autosync") return asn.autosyncConfigured();
  return !!(process.env.FLW_SECRET_KEY ?? "").trim();
}

export function failoverProvider(from: BillsProviderName = activeProvider()): BillsProviderName | null {
  const v = (process.env.BILLS_FAILOVER_PROVIDER ?? "").trim().toLowerCase();
  const p = ALL_PROVIDERS.find((x) => x === v) ?? null;
  if (!p || p === from) return null;
  return providerConfigured(p) ? p : null;
}

export function makeReferenceFor(p: BillsProviderName, orderId: string): string {
  if (p === "legitdataway") return lgt.legitReference(orderId);
  if (p === "legitbills") return lbl.legitBillsReference(orderId);
  if (p === "quicklysim") return qsm.quicklyReference(orderId);
  if (p === "paybeta") return pb.pbReference(orderId);
  if (p === "smeplug") return sme.smeReference(orderId);
  if (p === "autosync") return asn.autosyncReference(orderId);
  if (p === "plugng") return plg.plugngReference(orderId);
  return p === "vtpass" ? vtp.vtRequestId(orderId) : `NOLGIC-${orderId}`;
}

export async function catalogueOf(p: BillsProviderName, country: string = "NG"): Promise<flw.BillerItem[]> {
  await loadPricingRules();
  if (p === "vtpass") return country.toUpperCase() === "NG" ? vtp.vtGetBillCategories() : [];
  if (p === "paybeta") return country.toUpperCase() === "NG" ? pb.pbGetBillCategories() : [];
  if (p === "legitdataway") return country.toUpperCase() === "NG" ? lgt.legitDataCatalogue() : [];
  if (p === "legitbills") return country.toUpperCase() === "NG" ? legitbillsCatalogue() : [];
  if (p === "quicklysim") return country.toUpperCase() === "NG" ? qsm.quicklyCatalogue() : [];
  if (p === "plugng") return country.toUpperCase() === "NG" ? plg.plugngCatalogueAll(asn.AUTOSYNC_DISCO_IDS) : [];
  if (p === "smeplug") return country.toUpperCase() === "NG" ? smeCatalogueFor() : [];
  if (p === "autosync") return country.toUpperCase() === "NG" ? [...asn.autosyncCatalogue(), ...asn.autosyncTvCatalogue()] : [];
  return flw.getBillCategories(country);
}

export async function validateVia(p: BillsProviderName, itemCode: string, billerCode: string, identifier: string): Promise<flw.ValidateResult> {
  if (p === "plugng") return plugngValidate(identifier, billerCode);
  if (p === "vtpass") return vtp.vtValidate(itemCode, billerCode, identifier);
  if (p === "paybeta") return pb.pbValidate(itemCode, billerCode, identifier);
  if (p === "smeplug") return sme.smeValidate(identifier);
  if (p === "autosync") return asn.autosyncValidateAny(identifier, billerCode, itemCode);
  if (p === "legitbills") return legitbillsValidate(identifier, billerCode, itemCode);
  return flw.validateCustomer(itemCode, billerCode, identifier);
}

/**
 * Finds the same product on another provider's catalogue. Codes differ between providers, so the match is
 * by biller name (letters and digits only), then by kind (airtime or not) and, for fixed-price plans, by price.
 * Returns null unless exactly one product matches: a guess here would sell the wrong plan.
 */
export function findEquivalentItem(
  src: { biller_name: string; item_code: string; amount: number },
  catalogue: flw.BillerItem[]
): flw.BillerItem | null {
  const norm = (s: string) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  // Airtime names carry provider-specific suffixes ("MTN Airtime" vs "MTN Airtime VTU"), so compare the network only.
  const wantAirtime = src.item_code === "airtime";
  const key = (s: string) => (wantAirtime ? norm(String(s ?? "").toLowerCase().replace(/\b(airtime|vtu|top ?up|recharge)\b/g, "")) : norm(s));
  const name = key(src.biller_name);
  if (!name) return null;
  const amount = Math.round(Number(src.amount));
  const hits = catalogue.filter((i) => {
    // Flutterwave lists every airtime network under biller_name "AIRTIME" and names the network in name/short_name.
    const names = wantAirtime ? [i.biller_name, i.name, i.short_name] : [i.biller_name];
    if (!names.some((n) => key(n) === name)) return false;
    const isAirtime = i.item_code === "airtime" || !!i.is_airtime;
    if (isAirtime !== wantAirtime) return false;
    if (wantAirtime) return true;
    return !i.amount || Math.round(i.amount) === amount; // fixed-price plans must match the price paid; variable (0) matches any
  });
  return hits.length === 1 ? hits[0] : null;
}

/** Vend on a named provider (used by failover; createBillPayment is this for the active provider). */
export async function vendVia(p: BillsProviderName, params: Parameters<typeof createBillPayment>[0]): Promise<flw.BillPaymentResult> {
  if (p === "legitdataway") return lgt.legitVendData(params);
  if (p === "legitbills") return legitbillsVend(params);
  if (p === "quicklysim") return qsm.quicklyVend(params);
  if (p === "vtpass") return vtp.vtPay(params);
  if (p === "paybeta") return pb.pbPay(params);
  if (p === "smeplug") return sme.smeVend(params);
  if (p === "autosync") return asn.autosyncVendAny(params);
  if (p === "plugng") return plg.plugngInternetSupports(String(params.billerCode).toLowerCase()) ? plg.plugngVendInternet(params) : TV_BILLER_CODES.has(String(params.billerCode).toLowerCase()) ? plg.plugngVendCable(params) : plg.plugngVendElectricity(params);
  return flw.createBillPayment(params);
}

/** Highest NGN wallet across the active provider and the failover provider, for "can we deliver this order?" */
export async function bestNgnBalance(): Promise<number> {
  const alt = failoverProvider();
  const reads = [balanceOf(activeProvider()), alt ? balanceOf(alt) : Promise.reject(new Error("no failover"))];
  const values = await Promise.all(reads.map((r) => r.catch(() => -Infinity)));
  return Math.max(...values);
}

/** The provider's current price for a fixed-price item, or null if unknown or not fixed. Used to ask a payer to approve a new price. */
export async function currentItemPrice(billerCode: string, itemCode: string): Promise<number | null> {
  const prov = providerForBiller(billerCode, itemCode);
  if (prov === "legitdataway") return lgt.legitItemSellPrice(itemCode);
  if (prov === "quicklysim") return qsm.quicklyItemSellPrice(itemCode);
  if (prov === "smeplug" && sme.isSmeDataItem(itemCode)) {
    const live = await sme.smeDataPrice(itemCode).catch(() => null);
    return live === null ? null : Math.round(live);
  }
  if (prov === "flutterwave" || prov === "smeplug" || prov === "autosync" || prov === "legitbills") return null; // airtime and TV have no fixed price
  const { item } = prov === "paybeta"
    ? await pb.pbLookupItem(billerCode, itemCode)
    : await vtp.vtLookupItem(billerCode, itemCode);
  return item && item.amount > 0 ? Math.round(item.amount) : null;
}
