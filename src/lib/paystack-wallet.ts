// Nolgic wallets on Paystack: a Dedicated Virtual Account (DVA) per customer.
// The customer transfers money into their own NUBAN account number; Paystack sends charge.success
// (channel dedicated_nuban) to our webhook and we credit the wallet ledger.
//
// The BVN is sent to Paystack once, at sign-up, for identity validation. It is never stored here.
// Test mode: set PAYSTACK_SECRET_KEY to sk_test… and PAYSTACK_DVA_BANK=test-bank.
// Live: PAYSTACK_DVA_BANK is the provider slug Paystack gives you (for example titan-paystack).

import { PaystackError, paystackConfigured } from "@/lib/paystack";

const BASE = "https://api.paystack.co";

export type PaystackWalletProfile = {
  email: string;
  name: string;   // as on the BVN
  phone: string;  // Nigerian mobile number
  bvn: string;    // 11 digits
};

export type PaystackWalletResult = {
  customer_code: string;
  account_number: string;
  bank_name: string | null;
};

export function paystackWalletsConfigured(): boolean {
  return paystackConfigured();
}

export async function createPaystackWallet(p: PaystackWalletProfile): Promise<PaystackWalletResult> {
  if (!paystackConfigured()) throw new PaystackError("PAYSTACK_SECRET_KEY is not set");
  if (!/^\d{11}$/.test(p.bvn)) throw new PaystackError("A BVN is needed to open a wallet.");

  const parts = p.name.trim().split(/\s+/);
  const first = parts[0];
  const last = parts.slice(1).join(" ") || first;
  const bank = (process.env.PAYSTACK_DVA_BANK ?? "").trim() || "titan-paystack";

  // Creates the customer, validates the BVN and assigns the account in one call.
  const res = await fetch(`${BASE}/dedicated_account/assign`, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${(process.env.PAYSTACK_SECRET_KEY ?? "").trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: p.email,
      first_name: first,
      last_name: last,
      phone: p.phone,
      preferred_bank: bank,
      country: "NG",
      identification: { country: "NG", type: "bvn", value: p.bvn },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { /* non-JSON */ }
  // Log the status only: the body can echo the BVN.
  if (!res.ok || body?.status === false) {
    console.error(`[paystack-wallet] assign -> ${res.status}`);
    throw new PaystackError(body?.message ?? `Paystack HTTP ${res.status}`, undefined, res.status);
  }

  const data = body?.data ?? {};
  const customerCode: string | undefined = data?.customer?.customer_code ?? data?.customer_code;
  const accountNumber: string | undefined = data?.account_number ?? data?.dedicated_account?.account_number;
  const bankName: string | null = data?.bank?.name ?? data?.dedicated_account?.bank?.name ?? null;
  if (!customerCode) throw new PaystackError("Paystack didn't return a customer code.");
  if (!accountNumber) throw new PaystackError("Paystack didn't return an account number.");
  return { customer_code: customerCode, account_number: accountNumber, bank_name: bankName };
}
