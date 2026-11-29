// Pays a bill from a customer's Nolgic wallet balance. The debit uses the order reference, so a retry can't debit twice.
// If delivery fails, the same amount is credited back to the wallet by fulfilClaimedOrder's refund hook.

import { supabaseAdmin } from "@/lib/supabase";
import { fulfilClaimedOrder, type ClaimedOrder } from "@/lib/fulfil-order";
import { sendNgnReceiptEmail } from "@/lib/receipt-ngn";
import { creditWallet, debitWallet } from "@/lib/wallet-ledger";

export async function payOrderFromWallet(orderId: string, email: string, totalNgn: number): Promise<{ outcome: string }> {
  const db = supabaseAdmin();
  // Throws WalletError (not enough money) before anything is vended. The caller removes the unpaid order.
  await debitWallet(email, totalNgn, `pay-${orderId}`, "bill payment");

  const { data: claimed } = await db
    .from("orders")
    .update({ status: "paid" })
    .eq("id", orderId)
    .eq("status", "pending_payment")
    .select("*")
    .maybeSingle();
  if (!claimed) return { outcome: "already" };

  const result = await fulfilClaimedOrder(claimed as ClaimedOrder, {
    refund: async () => {
      await creditWallet(email, totalNgn, `refund-${orderId}`, "refund for a bill that wasn't delivered");
    },
    sendReceiptEmail: async (o, token) => { await sendNgnReceiptEmail(o as any, token); },
    paymentLabel: `Nolgic wallet, order ${orderId}`,
  });
  return { outcome: result.outcome };
}
