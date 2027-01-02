import { NextResponse } from "next/server";
import { ngnFeeSettings, feeSettingsFor, ngnMaxOrder, newCustomerPct } from "@/lib/ngn-fee";
import { getCountry } from "@/lib/countries";
import { loadPricingRules } from "@/lib/pricing-settings";
import { cardSurchargeOn } from "@/lib/paystack-fee";
import { walletOnly } from "@/lib/wallet-only";
import { ngnPayProvider } from "@/lib/flwpay";

// Public, non-secret checkout settings. The Nolgic mobile app and the home page read this so the fee and the
// min/max they show always match what the server charges. Loads the saved admin rules first, so the
// fee here is the one checkout uses.
export async function GET() {
  await loadPricingRules();
  const ng = getCountry("NG");
  return NextResponse.json({
    ngnEnabled: process.env.NEXT_PUBLIC_NGN_PAY_ENABLED === "1",
    // Always false now the holidays are over; kept so the installed app drops its Christmas look.
    christmas: false,
    // Card and bank checkout is offered only when it is switched on and Paystack is the card rail.
    cardPay: !walletOnly() && ngnPayProvider() === "paystack",
    // When true, card totals include Paystack's charge (see src/lib/paystack-fee.ts).
    cardSurcharge: cardSurchargeOn(),
    fee: ngnFeeSettings(),
    newCustomerPct: newCustomerPct(),
    fees: { airtime_data: feeSettingsFor("airtime_data"), tv: feeSettingsFor("tv"), electricity: feeSettingsFor("electricity") },
    minNgn: ng.minDomestic ?? ng.minLocal,
    maxNgn: ngnMaxOrder(ng.maxLocal),
  });
}
