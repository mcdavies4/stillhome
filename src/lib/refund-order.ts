// src/lib/refund-order.ts
// One place that knows how to give a customer their money back, whichever rail they paid with.
// Used by webhooks that settle an order later (e.g. the Paybeta webhook).

import { refundTransaction as paystackRefund } from "@/lib/paystack";
import { creditWallet } from "@/lib/wallet-ledger";
import { refundTransaction as flwRefund, payProviderLabel } from "@/lib/flwpay";

type PaidOrder = { id?: string; payment_provider?: string | null; paystack_reference?: string | null; flw_pay_id?: string | null; email?: string | null; amount_ngn?: number | null; service_fee_local?: number | null };

/** True when we can refund this order automatically (Stripe orders are refunded by hand). */
export function canAutoRefund(o: PaidOrder): boolean {
  if (o.payment_provider === "paystack") return !!o.paystack_reference;
  if (o.payment_provider === "flutterwave") return !!o.flw_pay_id;
  if (o.payment_provider === "wallet" || o.payment_provider === "paygrid") return !!o.email && !!o.id;
  return false;
}

/** Human-readable payment reference for alerts. */
export function paymentRefLabel(o: PaidOrder): string {
  if (o.payment_provider === "flutterwave") return `Flutterwave tx ${o.flw_pay_id ?? "?"}`;
  if (o.payment_provider === "paystack") return `Paystack ref ${o.paystack_reference ?? "?"}`;
  if (o.payment_provider === "wallet") return "Nolgic wallet";
  if (o.payment_provider === "paygrid") return `Paygrid transfer NLG-${o.id ?? "?"} (refunds go to the wallet)`;
  return payProviderLabel(o.payment_provider);
}

/** Full refund through the rail the customer paid with. Throws if it fails. */
export async function refundOrderPayment(o: PaidOrder): Promise<void> {
  if (o.payment_provider === "paystack" && o.paystack_reference) {
    await paystackRefund(o.paystack_reference);
    return;
  }
  if (o.payment_provider === "flutterwave" && o.flw_pay_id) {
    await flwRefund(o.flw_pay_id);
    return;
  }
  // A bank transfer (Paygrid) can't be pulled back automatically, so it is refunded to the customer's Nolgic wallet.
  if ((o.payment_provider === "wallet" || o.payment_provider === "paygrid") && o.id && o.email) {
    const total = Math.round(Number(o.amount_ngn ?? 0) + Number(o.service_fee_local ?? 0) + Number((o as { transfer_fee_ngn?: number }).transfer_fee_ngn ?? 0));
    if (total > 0) await creditWallet(o.email, total, `refund-${o.id}`, "refund");
    return;
  }
  throw new Error("No automatic refund route for this order");
}
