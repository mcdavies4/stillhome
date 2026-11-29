// Nolgic wallet balances. Every change is one row in wallet_ledger; the balance is the sum.
// A deposit is credited once: the reference is unique, so a repeated webhook is a no-op.

import { supabaseAdmin } from "@/lib/supabase";

export async function walletBalance(email: string): Promise<number> {
  const { data, error } = await supabaseAdmin().from("wallet_ledger").select("kind,amount_ngn").eq("email", email);
  if (error) throw new Error(`Could not read wallet balance: ${error.message}`);
  return (data ?? []).reduce((sum, r: any) => sum + (r.kind === "credit" ? Number(r.amount_ngn) : -Number(r.amount_ngn)), 0);
}

/** Adds a deposit. Returns "credited", or "duplicate" if this reference was already credited. */
export async function creditWallet(email: string, amountNgn: number, reference: string, note = "bank transfer"): Promise<"credited" | "duplicate"> {
  if (!Number.isInteger(amountNgn) || amountNgn <= 0) throw new Error("Credit amount must be a positive whole naira amount.");
  const { error } = await supabaseAdmin().from("wallet_ledger").insert({ email, kind: "credit", amount_ngn: amountNgn, reference, note });
  if (!error) return "credited";
  if (error.code === "23505") return "duplicate"; // unique violation: already credited
  throw new Error(`Could not credit wallet: ${error.message}`);
}


export class WalletError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WalletError";
  }
}

/** Takes money out of a wallet to pay for an order. The check and the debit run in one database call that locks
 *  the customer's ledger (migration 0038), so simultaneous payments can't overdraw the balance. */
export async function debitWallet(email: string, amountNgn: number, reference: string, note = "bill payment"): Promise<"debited" | "duplicate"> {
  if (!Number.isInteger(amountNgn) || amountNgn <= 0) throw new WalletError("Debit amount must be a positive whole naira amount.");
  const { data, error } = await supabaseAdmin().rpc("wallet_debit", { p_email: email, p_amount: amountNgn, p_reference: reference, p_note: note });
  if (error) throw new Error(`Could not debit wallet: ${error.message}`);
  if (data === "insufficient") throw new WalletError("Not enough in your wallet for this. Top up or pay another way.");
  if (data === "duplicate") return "duplicate";
  if (data === "debited") return "debited";
  throw new Error("Unexpected wallet debit result");
}

/** Card top-up references carry the amount: WAL-<naira>-<uuid>. Anything else returns null. */
export function topupAmountFromRef(reference: string): number | null {
  const m = /^WAL-(\d{3,7})-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(reference);
  return m ? Number(m[1]) : null;
}
