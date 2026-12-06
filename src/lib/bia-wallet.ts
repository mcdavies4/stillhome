// Nolgic wallets on BIA CONNECT: a dedicated virtual account (PalmPay rails) per customer.
// The customer transfers money into their own 10-digit account number; BIA sends a
// collection.successful webhook (signed with HMAC-SHA256 in X-Bia-Signature) and we credit the ledger.
//
// The BVN is sent once, at sign-up, for identity validation. It is never stored or logged here.
// Requires BIA_SECRET_KEY (bconv_test_sk_… in sandbox, bconv_live_sk_… in live) and BIA_MID.
// Business KYC must be approved on BIA's side before live virtual accounts can be created.

const BASE = "https://api.bia.com.ng";

export class BiaError extends Error {
  constructor(message: string, public status?: number, public code?: string) {
    super(message);
    this.name = "BiaError";
  }
}

export type BiaWalletProfile = {
  email: string;
  name: string;   // as on the BVN
  phone: string;  // 11-digit Nigerian mobile number
  bvn: string;    // 11 digits
};

export type BiaWalletResult = {
  virtual_account_id: string;
  account_number: string;
  bank_name: string | null;
};

export function biaConfigured(): boolean {
  return Boolean((process.env.BIA_SECRET_KEY ?? "").trim() && (process.env.BIA_MID ?? "").trim());
}

// Strip any 11-digit number (BVN) and cap length before logging.
const safe = (s: unknown) => String(s ?? "").replace(/\d{11}/g, "[id]").slice(0, 200);

async function biaRequest(method: "GET" | "POST", path: string, body?: unknown): Promise<any> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${(process.env.BIA_SECRET_KEY ?? "").trim()}`,
      "X-Bia-Mid": (process.env.BIA_MID ?? "").trim(),
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* non-JSON */ }
  if (!res.ok || json?.status === false) {
    const code: string | undefined = json?.errorCode;
    console.error(`[bia-wallet] ${path} -> ${res.status}${code ? ` ${code}` : ""}: ${safe(json?.message)}`);
    throw new BiaError(json?.message ?? `BIA HTTP ${res.status}`, res.status, code);
  }
  return json;
}

/** Opens a BIA dedicated virtual account for the customer, anchored to their BVN. */
export async function createBiaWallet(p: BiaWalletProfile): Promise<BiaWalletResult> {
  if (!biaConfigured()) throw new BiaError("BIA_SECRET_KEY or BIA_MID is not set");
  if (!/^\d{11}$/.test(p.bvn)) throw new BiaError("A BVN is needed to open a wallet.", 400);

  const json = await biaRequest("POST", "/api/v1/virtual-accounts", {
    customerName: p.name.trim(),
    customerEmail: p.email,
    customerPhone: p.phone,
    identityType: "bvn",
    bvn: p.bvn,
    // Stable per customer, so a retry cannot open a second account under the same reference.
    reference: `nolgic-${p.email.toLowerCase()}`,
  });

  const data = json?.data ?? {};
  const accountNumber: string | undefined = data?.virtualAccountNo;
  if (!accountNumber) throw new BiaError("BIA didn't return an account number.");
  return {
    virtual_account_id: String(data?.id ?? accountNumber),
    account_number: accountNumber,
    bank_name: data?.bankName ?? "PalmPay",
  };
}

// ---- Account name lookup (free) ----------------------------------------------------------

export type BiaLookupResult = { account_name: string; bank_code: string; account_number: string };

/** Confirms a 10-digit account belongs to a name before a withdrawal. */
export async function lookupBiaAccount(accountNumber: string, bankCode: string): Promise<BiaLookupResult> {
  if (!biaConfigured()) throw new BiaError("BIA_SECRET_KEY or BIA_MID is not set");
  if (!/^\d{10}$/.test(accountNumber)) throw new BiaError("Enter a 10-digit account number.", 400);
  const json = await biaRequest("POST", "/api/v1/lookup/account", { accountNumber, bankCode });
  const name: string | undefined = json?.data?.accountName;
  if (!name) throw new BiaError("BIA didn't return an account name.");
  return { account_name: name, bank_code: bankCode, account_number: accountNumber };
}

// ---- Withdrawals (wallet to bank) ---------------------------------------------------------

export type BiaTransferInput = {
  amountNgn: number;         // minimum NGN 100 per the docs
  bankCode: string;
  accountNumber: string;
  accountName: string;
  narration: string;
  reference: string;         // our idempotency key: the same reference is never paid twice
};

export type BiaTransferResult = { bia_reference: string; status: string; amount: number; fee: number };

export async function sendBiaTransfer(t: BiaTransferInput): Promise<BiaTransferResult> {
  if (!biaConfigured()) throw new BiaError("BIA_SECRET_KEY or BIA_MID is not set");
  if (!Number.isFinite(t.amountNgn) || t.amountNgn < 100) throw new BiaError("The minimum withdrawal is ₦100.", 400);
  if (!/^\d{10}$/.test(t.accountNumber)) throw new BiaError("Enter a 10-digit account number.", 400);

  const json = await biaRequest("POST", "/api/v1/transfers", {
    amount: t.amountNgn,
    recipientBankCode: t.bankCode,
    recipientAccountNumber: t.accountNumber,
    recipientAccountName: t.accountName,
    narration: t.narration.slice(0, 100),
    reference: t.reference,
  });
  const d = json?.data ?? {};
  return {
    bia_reference: String(d.reference ?? ""),
    status: String(d.status ?? "UNKNOWN"),
    amount: Number(d.amount ?? t.amountNgn),
    fee: Number(d.fee ?? 0),
  };
}

// ---- Webhook signature (HMAC-SHA256 over the raw body, hex, in X-Bia-Signature) -----------

export async function verifyBiaSignature(rawBody: string, signature: string | null): Promise<boolean> {
  const secret = (process.env.BIA_WEBHOOK_SECRET ?? "").trim();
  if (!secret || !signature) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const hex = Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, "0")).join("");
  // Constant-time comparison.
  if (hex.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
