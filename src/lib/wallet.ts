// Nolgic wallets on Flutterwave. Each customer gets a Flutterwave payout subaccount (an NGN wallet)
// with its own bank account number, so they can fund their wallet by bank transfer.
//
// Flutterwave stores the BVN/NIN. We send it once, at sign-up, and keep only Flutterwave's
// reference and the account number. Never log, store or echo the BVN/NIN.
//
// Requires a live, approved Flutterwave account (FLW_SECRET_KEY). Without it, createWallet() throws.

import { flwBase, flwExtraHeaders, FlwError } from "@/lib/flutterwave";
import { supabaseAdmin } from "@/lib/supabase";
import { alertFounder } from "@/lib/alerts";
import { createPaystackWallet, paystackWalletsConfigured } from "@/lib/paystack-wallet";
import { createBiaWallet } from "@/lib/bia-wallet";

export type WalletProfile = {
  email: string;
  name: string;      // as on the BVN or NIN
  phone: string;     // Nigerian mobile number
  bvn?: string;      // 11 digits
  nin?: string;      // 11 digits
};

export type WalletRecord = {
  email: string;
  account_reference: string;
  account_number: string;
  bank_name: string | null;
  account_name?: string | null;
  created_at: string;
};

const digits11 = (s: string | undefined) => (s ?? "").replace(/\s/g, "");

async function flwPost(path: string, body: unknown): Promise<any> {
  const res = await fetch(`${flwBase()}${path}`, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${(process.env.FLW_SECRET_KEY ?? "").trim()}`,
      "Content-Type": "application/json",
      ...flwExtraHeaders(),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = {};
  try { json = JSON.parse(text); } catch { /* keep raw */ }
  if (!res.ok || json?.status === "error") {
    // Log the path, status and Flutterwave's message. Strip any 11-digit number (BVN or NIN) and cap the length.
    const safeMsg = String(json?.message ?? "").replace(/\d{11}/g, "[id]").slice(0, 200);
    console.error(`[wallet] ${path} -> ${res.status}: ${safeMsg}`);
    throw new FlwError(json?.message ?? `Flutterwave HTTP ${res.status}`, text);
  }
  return json;
}

/** Reads a wallet we already created for this email, if any. */
export async function getWallet(email: string): Promise<WalletRecord | null> {
  const { data } = await supabaseAdmin().from("account_wallets").select("*").eq("email", email).maybeSingle();
  return (data as WalletRecord | null) ?? null;
}

/**
 * Creates the customer's wallet with Flutterwave and stores the reference and account number.
 * Idempotent: if the email already has a wallet, that wallet is returned and nothing is created.
 */
export async function createWallet(p: WalletProfile): Promise<WalletRecord> {
  const existing = await getWallet(p.email);
  if (existing) return existing;

  // BIA CONNECT when WALLET_PROVIDER=bia. Needs a BVN; the account is anchored to it.
  if ((process.env.WALLET_PROVIDER ?? "").trim() === "bia") {
    const bvnOnly = digits11(p.bvn);
    const bia = await createBiaWallet({ email: p.email, name: p.name, phone: p.phone, bvn: bvnOnly });
    const biaRow = {
      email: p.email,
      account_reference: bia.virtual_account_id,
      account_number: bia.account_number,
      bank_name: bia.bank_name,
      account_name: p.name,
      created_at: new Date().toISOString(),
    };
    const { error: biaErr } = await supabaseAdmin().from("account_wallets").insert(biaRow);
    if (biaErr) throw new Error(`Wallet saved at BIA but not recorded: ${biaErr.message}`);
    alertFounder("New Nolgic wallet", `${p.name} <${p.email}>\nBank: ${bia.bank_name ?? "-"}\nCreated: ${biaRow.created_at}`).catch(() => {});
    return biaRow as WalletRecord;
  }

  // Paystack is the wallet provider when WALLET_PROVIDER=paystack. Flutterwave stays as the fallback path below.
  if ((process.env.WALLET_PROVIDER ?? "").trim() === "paystack") {
    if (!paystackWalletsConfigured()) throw new Error("Paystack is not configured for wallets.");
    const bvnOnly = digits11(p.bvn);
    const ps = await createPaystackWallet({ email: p.email, name: p.name, phone: p.phone, bvn: bvnOnly });
    const psRow = {
      email: p.email,
      account_reference: ps.customer_code,
      account_number: ps.account_number,
      bank_name: ps.bank_name,
      account_name: p.name,
      created_at: new Date().toISOString(),
    };
    const { error: psErr } = await supabaseAdmin().from("account_wallets").insert(psRow);
    if (psErr) throw new Error(`Wallet saved at Paystack but not recorded: ${psErr.message}`);
    alertFounder("New Nolgic wallet", `${p.name} <${p.email}>\nBank: ${ps.bank_name ?? "-"}\nCreated: ${psRow.created_at}`).catch(() => {});
    return psRow as WalletRecord;
  }

  const bvn = digits11(p.bvn);
  const nin = digits11(p.nin);
  if (!/^\d{11}$/.test(bvn) && !/^\d{11}$/.test(nin)) throw new FlwError("A BVN or NIN is needed to open a wallet.");
  const [first, ...rest] = p.name.trim().split(/\s+/);

  // 1. The wallet. Flutterwave verifies the identity against the BVN or NIN.
  const wallet = await flwPost("/payout-subaccounts", {
    account_name: p.name.trim(),
    email: p.email,
    mobilenumber: p.phone,
    country: "NG",
    ...(bvn.length === 11 ? { bvn } : { nin }),
  });
  // Fail closed: only a successful Flutterwave response with a reference counts as a verified wallet.
  // Anything else leaves no wallet row, so an unverified identity never gets a funded account.
  if (wallet?.status !== "success") throw new FlwError("Flutterwave did not confirm the identity.", wallet);
  const ref: string | undefined = wallet?.data?.account_reference;
  let nuban: string | undefined = wallet?.data?.nuban;
  let bank: string | null = wallet?.data?.bank_name ?? null;
  if (!ref) throw new FlwError("Flutterwave didn't return a wallet reference.", wallet);

  // 2. If the wallet came back without an account number, issue a permanent virtual account for it.
  if (!nuban) {
    const va = await flwPost("/virtual-account-numbers", {
      email: p.email,
      is_permanent: true,
      currency: "NGN",
      firstname: first,
      lastname: rest.join(" ") || first,
      phonenumber: p.phone,
      narration: p.name.trim(),
      tx_ref: `wallet-${ref}`,
      ...(bvn.length === 11 ? { bvn } : { nin }),
    });
    nuban = va?.data?.account_number;
    bank = va?.data?.bank_name ?? bank;
    if (!nuban) throw new FlwError("Flutterwave didn't return an account number.", va);
  }

  const row = {
    email: p.email,
    account_reference: ref,
    account_number: nuban,
    bank_name: bank,
    account_name: p.name,
    created_at: new Date().toISOString(),
  };
  const { error } = await supabaseAdmin().from("account_wallets").insert(row);
  if (error) throw new Error(`Wallet saved at Flutterwave but not recorded: ${error.message}`);
  // Tell the founder. Never let an alert failure break sign-up.
  alertFounder(
    "New Nolgic wallet",
    `${p.name} <${p.email}>\nBank: ${bank ?? "-"}\nCreated: ${row.created_at}`
  ).catch(() => {});
  return row as WalletRecord;
}
