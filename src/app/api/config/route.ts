import { NextResponse } from "next/server";
import { ngnFeeSettings, feeSettingsFor, ngnMaxOrder } from "@/lib/ngn-fee";
import { getCountry } from "@/lib/countries";
import { loadPricingRules } from "@/lib/pricing-settings";
import { christmasOn } from "@/lib/seasonal";

// Public, non-secret checkout settings. The Nolgic mobile app and the home page read this so the fee and the
// min/max they show always match what the server charges. Loads the saved admin rules first, so the
// fee here is the one checkout uses.
export async function GET() {
  await loadPricingRules();
  const ng = getCountry("NG");
  return NextResponse.json({
    ngnEnabled: process.env.NEXT_PUBLIC_NGN_PAY_ENABLED === "1",
    christmas: christmasOn(),
    fee: ngnFeeSettings(),
    fees: { airtime_data: feeSettingsFor("airtime_data"), tv: feeSettingsFor("tv"), electricity: feeSettingsFor("electricity") },
    minNgn: ng.minDomestic ?? ng.minLocal,
    maxNgn: ngnMaxOrder(ng.maxLocal),
  });
}
