// Amount check for Paystack payments.
//
// When the customer pays Paystack's fee, Paystack's total is the price plus its own fee for that payment.
// So a payment is right if it equals the price, or the price plus exactly the fee Paystack reports for it.
// Anything less, or more than that, is a mismatch and is not delivered.
export function paidMatches(paidNgn: number, priceNgn: number, feeNgn: number): boolean {
  if (!Number.isFinite(paidNgn) || !Number.isFinite(priceNgn)) return false;
  const eq = (target: number) => Math.abs(paidNgn - target) <= 0.005;
  return eq(priceNgn) || (feeNgn > 0 && eq(priceNgn + feeNgn));
}
