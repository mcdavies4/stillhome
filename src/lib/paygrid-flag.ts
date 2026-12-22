// Safe to import in the browser (no server code).
// NEXT_PUBLIC_PAYGRID_TRANSFER=1 shows "Pay by bank transfer". The server also needs PAYGRID_SECRET_KEY,
// so the flag alone can never send a customer to a dead end.
export const paygridTransferOn = () => (process.env.NEXT_PUBLIC_PAYGRID_TRANSFER ?? "").trim() === "1";

// Flat fee added to a bank-transfer order (covers Paygrid's charge). NEXT_PUBLIC_TRANSFER_FEE_NGN, default ₦50.
export function transferFeeNgn(): number {
  const v = Number((process.env.NEXT_PUBLIC_TRANSFER_FEE_NGN ?? "50").trim());
  return Number.isFinite(v) && v >= 0 ? Math.round(v) : 50;
}

/** Everything the customer pays for a naira order: bill + service fee + any transfer fee. */
export const orderTotalNgn = (o: { amount_ngn: unknown; service_fee_local?: unknown; transfer_fee_ngn?: unknown }) =>
  Number(o.amount_ngn) + Number(o.service_fee_local ?? 0) + Number(o.transfer_fee_ngn ?? 0);
