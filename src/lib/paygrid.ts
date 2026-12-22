// src/lib/paygrid.ts
// Paygrid: naira bank transfers. Each order gets a one-time account number; the money settles straight into
// Nolgic's own bank account at Paygrid's partner bank. Paygrid never holds it, so there is nothing to withdraw.
//
// Env (server only):
//   PAYGRID_SECRET_KEY       sk_test_... (test) or sk_live_... (live), from Paygrid -> Developers
//   PAYGRID_WEBHOOK_SECRET   from Paygrid -> Developers -> Webhook signing secret
//   PAYGRID_API_URL          optional, defaults to the Paygrid app
// Public switch (website + app show the button):
//   NEXT_PUBLIC_PAYGRID_TRANSFER=1

import { createHmac, timingSafeEqual } from "node:crypto";

const key = () => (process.env.PAYGRID_SECRET_KEY ?? "").trim();
const base = () => (process.env.PAYGRID_API_URL ?? "https://paygrid-silk.vercel.app").replace(/\/+$/, "");

export const paygridConfigured = () => key().startsWith("sk_");
export const paygridIsTestMode = () => key().startsWith("sk_test_");
export { paygridTransferOn } from "@/lib/paygrid-flag";

export const paygridReferenceFor = (orderId: string) => `NLG-${orderId}`;
export const orderIdFromPaygridRef = (ref: string): string | null => {
  const m = /^NLG-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(ref ?? "");
  return m ? m[1].toLowerCase() : null;
};

export class PaygridError extends Error {
  constructor(message: string, public http: number) {
    super(message);
    this.name = "PaygridError";
  }
}
export const paygridNotFound = (e: unknown) => e instanceof PaygridError && e.http === 404;

export interface PaygridOrder {
  reference: string;
  status: "pending" | "partial" | "paid" | "overpaid" | "expired" | string;
  mode: "test" | "live";
  amount_kobo: number;
  amount_received_kobo: number;
  balance_kobo: number;
  overpaid_by_kobo: number;
  expires_at: string | null;
  paid_at: string | null;
  checkout_url: string;
  receipt_url: string | null;
  transfer: { account_number: string; account_name: string; bank_name: string } | null;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!paygridConfigured()) throw new PaygridError("Paygrid is not configured", 503);
  const r = await fetch(`${base()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await r.json().catch(() => null)) as { status?: boolean; data?: T; message?: string } | null;
  if (!r.ok || !body?.status) throw new PaygridError(body?.message ?? `Paygrid HTTP ${r.status}`, r.status);
  return body.data as T;
}

/** Creates the Paygrid order for a Nolgic order (or returns the existing one, so a retry never makes a second account). */
export async function createPaygridOrder(p: { orderId: string; email: string; amountNgn: number; label?: string }): Promise<PaygridOrder> {
  const reference = paygridReferenceFor(p.orderId);
  try {
    return await getPaygridOrder(reference);
  } catch (e) {
    if (!paygridNotFound(e)) throw e;
  }
  return call<PaygridOrder>("/api/v1/orders", {
    method: "POST",
    body: JSON.stringify({
      amount_kobo: Math.round(p.amountNgn * 100),
      reference,
      customer_email: p.email,
      metadata: { nolgic_order_id: p.orderId, ...(p.label ? { item: p.label } : {}) },
    }),
  });
}

export function getPaygridOrder(reference: string): Promise<PaygridOrder> {
  return call<PaygridOrder>(`/api/v1/orders/${encodeURIComponent(reference)}`);
}

/** A part-paid customer whose account has closed gets a fresh one for the rest (Paygrid's public checkout call). */
export async function paygridBalanceAccount(reference: string): Promise<PaygridOrder> {
  const r = await fetch(`${base()}/api/checkout/${encodeURIComponent(reference)}/balance-account`, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await r.json().catch(() => null)) as { status?: boolean; data?: PaygridOrder; message?: string } | null;
  if (!r.ok || !body?.status) throw new PaygridError(body?.message ?? `Paygrid HTTP ${r.status}`, r.status);
  return body.data as PaygridOrder;
}

/** Paygrid signs the raw body: hex HMAC-SHA256 with the webhook secret, in the x-paygrid-signature header. */
export function paygridVerifyWebhook(rawBody: string, signature: string | null): boolean {
  const secret = (process.env.PAYGRID_WEBHOOK_SECRET ?? "").trim();
  if (!secret || !signature) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const got = Buffer.from(signature.trim());
  return want.length === got.length && timingSafeEqual(want, got);
}
