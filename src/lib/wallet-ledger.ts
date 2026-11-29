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
