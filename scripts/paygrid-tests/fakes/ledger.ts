import { S } from "./state";
export async function creditWallet(email: string, amount: number, ref: string, note = "") {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("bad amount " + amount);
  if (S.credits.some((c: any) => c.ref === ref)) return "duplicate";
  S.credits.push({ email, amount, ref, note }); return "credited";
}
