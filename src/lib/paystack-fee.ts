// Paystack's charge on a local (Nigerian) card or bank payment: 1.5% + ₦100, capped at ₦2,000.
// The ₦100 is waived for amounts under ₦2,500. Source: Paystack pricing page, checked 12 Dec 2026.
//
// Card payers cover this on top of the service fee, so a wallet payment (which has no processor charge)
// costs less. Off until PAYSTACK_CARD_SURCHARGE=1 is set, so no customer price changes by accident.

export function paystackCardFee(amountNgn: number): number {
  if (!Number.isFinite(amountNgn) || amountNgn <= 0) return 0;
  const flat = amountNgn >= 2500 ? 100 : 0;
  return Math.round(Math.min(2000, amountNgn * 0.015 + flat));
}

// NEXT_PUBLIC_ so the website and the app read the same switch (both show the same card total).
export function cardSurchargeOn(): boolean {
  return (process.env.NEXT_PUBLIC_PAYSTACK_CARD_SURCHARGE ?? "").trim() === "1";
}
