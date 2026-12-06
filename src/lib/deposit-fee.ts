// Fee on bank-transfer deposits into a Nolgic wallet: ₦50 on every deposit of ₦500 or more.
// Deposits under ₦500 are credited in full. The fee is taken from the amount credited, so a
// ₦500 deposit credits ₦450. Card top-ups are not charged this fee.
export const DEPOSIT_FEE_NGN = 50;
export const DEPOSIT_FEE_FROM_NGN = 500;

export function depositFee(amountNgn: number): number {
  return amountNgn >= DEPOSIT_FEE_FROM_NGN ? DEPOSIT_FEE_NGN : 0;
}

/** Splits a deposit into the amount to credit and the fee taken. */
export function applyDepositFee(amountNgn: number): { credit: number; fee: number; note: string } {
  const fee = depositFee(amountNgn);
  return {
    credit: amountNgn - fee,
    fee,
    note: fee ? `bank transfer (₦${fee} deposit fee)` : "bank transfer",
  };
}
