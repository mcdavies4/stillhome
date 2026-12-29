// Plug.ng Business API: electricity (DISCO) client. Validates a meter, buys tokens, and recovers
// the token through Transaction Status. Routed only when BILLS_PROVIDER_ELECTRICITY=plugng.
//
// Documented endpoints used here (Plug Business API, Postman collection):
//   POST {base}/buy-electricity      body: { service_provider, recipient, amount, reference }
//                                    reply: token, units, recipient_name, address, processing_fee, status
//   GET  {base}/transaction-status?reference=&business_reference=
//                                    status 2 = Successful; is_successful, is_pending, is_failed,
//                                    bill_details.token
//   GET  {base}/wallet-balance       balance, locked_balance
//   Auth: Authorization: Bearer <token>. Bill purchases do NOT need the RSA request signature
//         (signing is only for payouts, eSIMs, top-ups and gift cards).
//
// Safety rules (same as Legitdataway): only a clean 4xx rejection is "not vended" (safe to refund).
// Timeouts, 5xx and unclear answers go to review. Only a reply that clearly says the vend succeeded
// with a token counts as delivered. Nothing here refunds on silence.
//
// Config (Vercel, set by the owner): PLUGNG_API_KEY (Bearer token), PLUGNG_BASE (optional;
// defaults to live, set https://business-api-sandbox.plug.ng to test).
//
// OPEN ITEMS (from the docs supplied so far):
//   - Kano maps to Plug's "kedc" (inferred; confirm on the first purchase). Yola is not on Plug.
//   - Minimum and maximum amount per DISCO are not known yet, so no min/max check is applied here.
//   - Meter validation uses POST /validate-recipient { provider_code, recipient } and returns
//     data.details.customer_name, shown to the buyer before they pay.

import { FlwError, type BillerItem, type BillPaymentResult, type ValidateResult } from "@/lib/flutterwave";

const base = () => (process.env.PLUGNG_BASE ?? "https://business-api.plug.ng").trim().replace(/\/+$/, "");
const apiKey = () => (process.env.PLUGNG_API_KEY ?? "").trim();

/** Our DISCO codes (the codes autosync.ts uses) mapped to Plug's service_provider codes. Confirmed codes only. */
// From Plug's GET /api/v1/services (service code "electricity"). Yola has no Plug.ng code and stays on the active provider.
// Kano: Plug lists "kedc"; confirm it is Kano (KEDCO) on the first purchase.
export const PLUGNG_DISCO_CODES: Record<string, string> = {
  aba: "aba-electric",
  abuja: "aedc",
  benin: "bedc",
  eko: "ekedc",
  enugu: "enugu-disco",
  ibadan: "ibedc",
  ikeja: "ikedc",
  jos: "jedc",
  kaduna: "kaedco",
  kano: "kedc",
  port: "phedc",
};

export const plugngSupports = (billerCode: string): boolean => billerCode in PLUGNG_DISCO_CODES;
export const plugngConfigured = (): boolean => !!apiKey();

function notVended(message: string, raw?: unknown): FlwError {
  const e = new FlwError(message, raw);
  e.notVended = true;
  return e;
}

async function plugFetch(path: string, init: RequestInit = {}): Promise<{ http: number; body: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    // Plug's documented endpoints live under /api/v1 (e.g. /api/v1/wallet-balance). Add it unless PLUGNG_BASE already has it.
    const root = base();
    const api = /\/api\/v1$/.test(root) ? root : `${root}/api/v1`;
    const res = await fetch(`${api}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey()}`,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      signal: ctrl.signal,
      cache: "no-store",
    });
    const body = await res.json().catch(() => null);
    return { http: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Meter check against Plug's POST /validate-recipient { provider_code, recipient }.
 * Returns the customer name on the meter so the buyer can confirm it before paying.
 * A clean refusal or an unreachable Plug is reported as not verified, never as a guess.
 */
export async function plugngValidateElectricity(identifier: string, billerCode: string): Promise<ValidateResult> {
  const meter = identifier.trim();
  const providerCode = PLUGNG_DISCO_CODES[billerCode];
  const formatOk = plugngSupports(billerCode) && /^\d{11}$/.test(meter);
  const fail = (message: string): ValidateResult => ({
    response_code: "01",
    response_message: message,
    name: null,
    customer: identifier,
    minimum: 0,
    maximum: 0,
    fee: 0,
  });

  if (!formatOk) return fail("Meter number must be 11 digits and the distributor must be available");
  if (!plugngConfigured()) return fail("Meter check is unavailable right now. Try again shortly.");

  let r: { http: number; body: any };
  try {
    r = await plugFetch("/validate-recipient", {
      method: "POST",
      body: JSON.stringify({ provider_code: providerCode, recipient: meter }),
    });
  } catch {
    return fail("We could not check this meter right now. Try again in a moment.");
  }

  const data = r.body?.data;
  const name = String(data?.details?.customer_name ?? "").trim();
  if (r.http === 200 && r.body?.status === true && data?.valid === true && name) {
    return {
      response_code: "00",
      response_message: "Successful",
      name,
      customer: identifier,
      minimum: 0,
      maximum: 0,
      fee: 0,
    };
  }
  if (r.http === 200 || r.http === 422 || r.http === 404) {
    return fail("This meter number was not found with the distributor. Check the number and try again.");
  }
  return fail("We could not check this meter right now. Try again in a moment.");
}

/**
 * Buy electricity. Throws notVended only on a clean rejection or when nothing was sent.
 * A reply that is not clearly successful with a token goes to review (plain error), never a refund.
 */
export async function plugngVendElectricity(params: {
  billerCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!apiKey()) throw notVended("Plug.ng isn't configured, so nothing was bought.");
  const service_provider = PLUGNG_DISCO_CODES[params.billerCode];
  if (!service_provider) throw notVended("This distributor is not available on Plug.ng, so nothing was bought.");

  let r: { http: number; body: any };
  try {
    r = await plugFetch("/buy-electricity", {
      method: "POST",
      body: JSON.stringify({
        service_provider,
        recipient: params.identifier,
        amount: Math.round(params.amountLocal),
        reference: params.reference,
      }),
    });
  } catch {
    throw new FlwError("Plug.ng did not answer in time; the outcome is unknown", null);
  }

  const b = r.body ?? {};
  const token = b?.token ?? b?.data?.token ?? null;
  const okHttp = r.http >= 200 && r.http < 300;
  const succeeded = okHttp && b?.status !== false && b?.status !== "failed" && !!token;

  if (succeeded) {
    return {
      amount: params.amountLocal,
      flw_ref: params.reference,
      tx_ref: params.reference,
      reference: params.reference,
      extra: `token:${token}`,
    };
  }
  const clearlyRejected = (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) || b?.status === false;
  if (clearlyRejected) {
    const msg = String(b?.message ?? "");
    throw notVended(`Plug.ng rejected the electricity purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, b);
  }

  // Plug can accept the purchase (HTTP 200, status pending) and issue the token a little later.
  // Ask the transaction status a few times before sending the order to review.
  console.log(`[plugng] buy-electricity reply without token (HTTP ${r.http}): ${JSON.stringify(b).slice(0, 300)}`);
  if (okHttp && b?.status !== false) {
    for (let i = 0; i < PLUGNG_TOKEN_POLLS; i++) {
      await new Promise((resolve) => setTimeout(resolve, PLUGNG_TOKEN_POLL_MS));
      const s = await plugngStatus(params.reference).catch(() => null);
      if (!s) continue;
      if (s.state === "success" && s.token) {
        return {
          amount: params.amountLocal,
          flw_ref: params.reference,
          tx_ref: params.reference,
          reference: params.reference,
          extra: `token:${s.token}`,
        };
      }
      if (s.state === "failed") {
        throw notVended("Plug.ng reports the electricity purchase failed, so nothing was bought.", s);
      }
    }
  }
  throw new FlwError(`Plug.ng electricity outcome unclear (HTTP ${r.http})`, b);
}

const PLUGNG_TOKEN_POLLS = 3;
const PLUGNG_TOKEN_POLL_MS = 8000;

/** Catalogue: each mapped DISCO, prepaid or postpaid. Mirrors legitElectricityCatalogue. */
export function plugngElectricityCatalogue(names: Record<string, { id: number; name: string }>): BillerItem[] {
  const out: BillerItem[] = [];
  for (const code of Object.keys(PLUGNG_DISCO_CODES)) {
    const d = names[code];
    if (!d) continue;
    for (const [type, n] of [["prepaid", 1], ["postpaid", 2]] as const) {
      out.push({
        id: 900000 + (names[code].id * 10) + n,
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

/** Transaction Status: the only way to recover a token whose reply was lost. */
export async function plugngStatus(reference: string): Promise<{
  found: boolean;
  state: "success" | "failed" | "pending" | "not_found";
  token: string | null;
  detail: string;
}> {
  const r = await plugFetch(
    `/transaction-status?reference=${encodeURIComponent(reference)}&business_reference=${encodeURIComponent(reference)}`,
  );
  if (r.http === 404) return { found: false, state: "not_found", token: null, detail: "not found" };
  if (r.http < 200 || r.http >= 300) throw new FlwError(`Plug.ng status unavailable (HTTP ${r.http})`, r.body);
  const d = r.body?.data ?? r.body ?? {};
  const token = d?.bill_details?.token ?? null;
  if (d?.status === 2 || d?.is_successful === true) {
    return { found: true, state: "success", token: token ? String(token) : null, detail: "successful" };
  }
  if (d?.is_failed === true) return { found: true, state: "failed", token: null, detail: "failed" };
  return { found: true, state: "pending", token: null, detail: "pending" };
}

/** Wallet balance (NGN). Used for the provider's balance check. */
export async function plugngBalance(): Promise<number> {
  const r = await plugFetch("/wallet-balance");
  if (r.http < 200 || r.http >= 300) throw new FlwError(`Plug.ng balance unavailable (HTTP ${r.http})`, r.body);
  const n = Number(r.body?.data?.balance ?? r.body?.balance);
  if (!Number.isFinite(n)) throw new FlwError("Plug.ng balance reply was unreadable", r.body);
  return n;
}

/**
 * Balance for the admin wallet card. Tries the live read first and saves it. If Plug.ng cannot answer,
 * it shows the last balance that was read live, marked as not live, so the card still shows a number.
 * Purchase decisions keep using plugngBalance() (live only).
 */
export async function plugngBalanceReport(): Promise<{ balance: number; live: boolean; updatedAt: string | null }> {
  try {
    const balance = await plugngBalance();
    const now = new Date().toISOString();
    try {
      const { supabaseAdmin } = await import("@/lib/supabase");
      await supabaseAdmin().from("provider_balances").upsert({ provider: "plugng", balance, currency: "NGN", source: "live", updated_at: now });
    } catch (e) {
      console.error("[plugng] could not save balance", (e as any)?.message ?? e);
    }
    return { balance, live: true, updatedAt: now };
  } catch (liveErr) {
    const { supabaseAdmin } = await import("@/lib/supabase");
    const { data } = await supabaseAdmin().from("provider_balances").select("balance,updated_at").eq("provider", "plugng").maybeSingle();
    if (!data) throw liveErr;
    return { balance: Number(data.balance), live: false, updatedAt: String(data.updated_at) };
  }
}

/** Reference for an electricity vend. "PLG" keeps it apart from every other provider. */
export const plugngReference = (orderId: string): string => `PLG${orderId.replace(/-/g, "").toLowerCase()}`;
export const isPlugngReference = (ref: string): boolean => /^PLG[0-9a-f]{32}$/i.test(ref);

// ───────────────────────── cable TV (DStv, GOtv, StarTimes) ─────────────────────────
// Plan codes come from GET /api/v1/packages?provider_code=<code> (live, so prices stay current).
// Purchase: POST /api/v1/buy-cable { service_provider, recipient, package_id (= plan code), amount, reference }.
// Subscriptions activate 5 to 15 minutes after payment, so there is no token to return.

export const PLUGNG_CABLE_CODES: Record<string, string> = {
  dstv: "dstv",
  gotv: "gotv",
  startimes: "startimes",
};

export const plugngCableSupports = (billerCode: string): boolean => billerCode in PLUGNG_CABLE_CODES;

/** Smartcard / IUC check. Format only: digits, 8 to 12 long. A bad number is refused cleanly by the vend. */
export async function plugngValidateCable(identifier: string, billerCode: string): Promise<ValidateResult> {
  const ok = plugngCableSupports(billerCode) && /^\d{8,12}$/.test(identifier.trim());
  return {
    response_code: ok ? "00" : "01",
    response_message: ok ? "Successful" : "Smartcard or IUC number must be 8 to 12 digits",
    name: null,
    customer: identifier,
    minimum: 0,
    maximum: 0,
    fee: 0,
  };
}

/** Live plan list for each cable provider. A provider that fails to answer is left out, not guessed. */
export async function plugngCableCatalogue(): Promise<BillerItem[]> {
  if (!apiKey()) return [];
  const lists = await Promise.all(
    Object.keys(PLUGNG_CABLE_CODES).map(async (code) => {
      try {
        const r = await plugFetch(`/packages?provider_code=${encodeURIComponent(PLUGNG_CABLE_CODES[code])}`);
        if (r.http < 200 || r.http >= 300) return [] as BillerItem[];
        const providerName = String(r.body?.data?.provider?.name ?? code.toUpperCase());
        const pkgs: any[] = Array.isArray(r.body?.data?.packages) ? r.body.data.packages : [];
        return pkgs
          .map((p) => ({ p, amount: Number(p?.amount) }))
          .filter(({ p, amount }) => p?.code && amount > 0)
          .map(({ p, amount }) => ({
            id: 0,
            biller_code: code,
            item_code: String(p.code),
            name: String(p.name ?? p.code),
            biller_name: providerName,
            short_name: code.toUpperCase(),
            amount,
            fee: 0,
            country: "NG",
            is_airtime: false,
            label_name: "Smartcard / IUC number",
          } as BillerItem));
      } catch {
        return [] as BillerItem[];
      }
    }),
  );
  const flat = lists.flat();
  flat.forEach((it, i) => (it.id = 800000 + i));
  return flat;
}

// ───────────────────────── internet (Spectranet, Smile) ─────────────────────────
// Purchase: POST /api/v1/buy-internet { service_provider, recipient, package_id, amount, reference }.
// Plan list: GET /api/v1/packages?provider_code=<code>, the same as cable. Subscriptions are instant.

export const PLUGNG_INTERNET_CODES: Record<string, string> = {
  spectranet: "spectranet",
  smile: "smile",
};

export const plugngInternetSupports = (billerCode: string): boolean => billerCode in PLUGNG_INTERNET_CODES;

/** Account or phone check: format only. A bad account is refused cleanly by the vend. */
export async function plugngValidateInternet(identifier: string, billerCode: string): Promise<ValidateResult> {
  const ok = plugngInternetSupports(billerCode) && /^[A-Za-z0-9]{4,20}$/.test(identifier.trim());
  return {
    response_code: ok ? "00" : "01",
    response_message: ok ? "Successful" : "Account ID must be 4 to 20 letters or digits",
    name: null,
    customer: identifier,
    minimum: 0,
    maximum: 0,
    fee: 0,
  };
}

/** Live plan list for each internet provider. A provider that fails to answer is left out, not guessed. */
export async function plugngInternetCatalogue(): Promise<BillerItem[]> {
  if (!apiKey()) return [];
  const lists = await Promise.all(
    Object.keys(PLUGNG_INTERNET_CODES).map(async (code) => {
      try {
        const r = await plugFetch(`/packages?provider_code=${encodeURIComponent(PLUGNG_INTERNET_CODES[code])}`);
        if (r.http < 200 || r.http >= 300) return [] as BillerItem[];
        const providerName = String(r.body?.data?.provider?.name ?? code.toUpperCase());
        const pkgs: any[] = Array.isArray(r.body?.data?.packages) ? r.body.data.packages : [];
        // Plug.ng identifies internet plans by name (SPEC-500, SMILE-1000); the code field is "0" for all of them.
        const seen = new Set<string>();
        return pkgs
          .map((p) => ({ p, amount: Number(p?.amount) }))
          .filter(({ p, amount }) => typeof p?.name === "string" && p.name.trim() !== "" && amount > 0)
          .filter(({ p }) => (seen.has(p.name) ? false : (seen.add(p.name), true)))
          .map(({ p, amount }) => ({
            id: 0,
            biller_code: code,
            item_code: String(p.name),
            name: String(p.name),
            biller_name: providerName,
            short_name: code.toUpperCase(),
            amount,
            fee: 0,
            country: "NG",
            is_airtime: false,
            label_name: "Account ID",
          } as BillerItem));
      } catch {
        return [] as BillerItem[];
      }
    }),
  );
  const flat = lists.flat();
  flat.forEach((it, i) => (it.id = 900000 + i));
  return flat;
}

/** Buy an internet plan. A clean rejection is notVended (safe to refund); anything unclear goes to review. */
export async function plugngVendInternet(params: {
  billerCode: string;
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!apiKey()) throw notVended("Plug.ng isn't configured, so nothing was bought.");
  if (!plugngInternetSupports(params.billerCode)) throw notVended("This internet provider is not available on Plug.ng, so nothing was bought.");

  const pkg = /^\d+$/.test(params.itemCode) ? Number(params.itemCode) : params.itemCode;
  let r: { http: number; body: any };
  try {
    r = await plugFetch("/buy-internet", {
      method: "POST",
      body: JSON.stringify({
        service_provider: PLUGNG_INTERNET_CODES[params.billerCode],
        recipient: params.identifier,
        package_id: pkg,
        amount: Math.round(params.amountLocal),
        reference: params.reference,
      }),
    });
  } catch {
    throw new FlwError("Plug.ng did not answer in time; the outcome is unknown", null);
  }

  const b = r.body ?? {};
  const st = String(b?.status ?? "").toLowerCase();
  const okHttp = r.http >= 200 && r.http < 300;
  if (okHttp && (st === "successful" || st === "success" || b?.status === true)) {
    return {
      amount: params.amountLocal,
      flw_ref: params.reference,
      tx_ref: params.reference,
      reference: params.reference,
      extra: null,
    };
  }
  const clearlyRejected = (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) || b?.status === false || st === "failed";
  if (clearlyRejected) {
    const msg = String(b?.message ?? "");
    throw notVended(`Plug.ng rejected the internet purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, b);
  }
  throw new FlwError(`Plug.ng internet outcome unclear (HTTP ${r.http})`, b);
}

/** Every Plug.ng catalogue item: electricity (static) plus cable (live). */
export async function plugngCatalogueAll(names: Record<string, { id: number; name: string }>): Promise<BillerItem[]> {
  return [...plugngElectricityCatalogue(names), ...(await plugngCableCatalogue()), ...(await plugngInternetCatalogue())];
}

/** Buy a cable plan. A clean rejection is notVended (safe to refund); anything unclear goes to review. */
export async function plugngVendCable(params: {
  billerCode: string;
  itemCode: string;
  identifier: string;
  amountLocal: number;
  reference: string;
}): Promise<BillPaymentResult> {
  if (!apiKey()) throw notVended("Plug.ng isn't configured, so nothing was bought.");
  if (!plugngCableSupports(params.billerCode)) throw notVended("This TV provider is not available on Plug.ng, so nothing was bought.");

  let r: { http: number; body: any };
  try {
    r = await plugFetch("/buy-cable", {
      method: "POST",
      body: JSON.stringify({
        service_provider: PLUGNG_CABLE_CODES[params.billerCode],
        recipient: params.identifier,
        package_id: params.itemCode,
        amount: Math.round(params.amountLocal),
        reference: params.reference,
      }),
    });
  } catch {
    throw new FlwError("Plug.ng did not answer in time; the outcome is unknown", null);
  }

  const b = r.body ?? {};
  const st = String(b?.status ?? "").toLowerCase();
  const okHttp = r.http >= 200 && r.http < 300;
  if (okHttp && (st === "successful" || st === "success" || b?.status === true)) {
    return {
      amount: params.amountLocal,
      flw_ref: params.reference,
      tx_ref: params.reference,
      reference: params.reference,
      extra: null,
    };
  }
  const clearlyRejected = (r.http >= 400 && r.http < 500 && r.http !== 408 && r.http !== 429) || b?.status === false || st === "failed";
  if (clearlyRejected) {
    const msg = String(b?.message ?? "");
    throw notVended(`Plug.ng rejected the TV purchase (HTTP ${r.http})${msg ? `: ${msg}` : ""}`, b);
  }
  throw new FlwError(`Plug.ng TV outcome unclear (HTTP ${r.http})`, b);
}
