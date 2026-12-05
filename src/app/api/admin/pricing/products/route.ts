import { NextResponse } from "next/server";
import { adminGate } from "@/lib/admin-auth";
import { loadPricingRules, saveFixedPrice } from "@/lib/pricing-settings";
import { customerPrice, fixedPriceOf, markupPrice, walletPriceOf } from "@/lib/pricing-rules";
import { smeDataCatalogue } from "@/lib/smeplug";
import { legitDataCatalogue } from "@/lib/legitdataway";
import { quicklyDataCatalogue } from "@/lib/quicklysim";
import type { BillerItem } from "@/lib/flutterwave";

export const dynamic = "force-dynamic";

const RULE_FOR: Record<string, { provider: string; rule: string }> = {
  data: { provider: "SMEPlug", rule: "data_smeplug" },
  legit: { provider: "Legitdataway", rule: "data_legitdataway" },
  qsim: { provider: "QuicklySIM", rule: "data_quicklysim" },
};

function providerOf(itemCode: string) {
  const prefix = itemCode.split(":")[0];
  return RULE_FOR[prefix] ?? null;
}

/** Every data product we sell, from each provider's own catalogue, with the wallet price and the price in force. */
async function allProducts(): Promise<{ provider: string; item_code: string; name: string; wallet: number | null; current: number; rule_price: number | null; fixed: number | null; biller: string }[]> {
  await loadPricingRules(true);
  const lists: BillerItem[] = [
    ...(await smeDataCatalogue().catch(() => [] as BillerItem[])),
    ...legitDataCatalogue(),
    ...(await quicklyDataCatalogue().catch(() => [] as BillerItem[])),
  ];
  return lists.map((it) => {
    const meta = providerOf(it.item_code);
    const wallet = walletPriceOf(it.item_code);
    return {
      provider: meta?.provider ?? "Other",
      item_code: it.item_code,
      name: it.name,
      biller: String(it.biller_name ?? ""),
      wallet,
      current: Math.round(Number(it.amount)),
      rule_price: meta && wallet !== null ? markupPrice(wallet, meta.rule) : null,
      fixed: fixedPriceOf(it.item_code),
    };
  });
}

// Founder-only: all data products with platform price, our price and any fixed price.
export async function GET(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  return NextResponse.json({ products: await allProducts() });
}

// Founder-only: set or clear one product's fixed price. Body: { item_code, fixed } (fixed = null clears it).
export async function POST(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  const b = await req.json().catch(() => null);
  if (!b || typeof b.item_code !== "string") return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const products = await allProducts();
  const product = products.find((p) => p.item_code === b.item_code);
  if (!product) return NextResponse.json({ error: "That product isn't on sale right now." }, { status: 400 });
  const fixed = b.fixed === null || b.fixed === "" ? null : Number(b.fixed);
  if (fixed !== null) {
    if (product.wallet === null) return NextResponse.json({ error: "No platform price for this product, so a fixed price can't be checked." }, { status: 400 });
    if (!Number.isFinite(fixed) || fixed < product.wallet) {
      return NextResponse.json({ error: `The price can't be below the platform price of ₦${product.wallet.toLocaleString("en-NG")}.` }, { status: 400 });
    }
  }
  const res = await saveFixedPrice(b.item_code, fixed);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true, customer_price: customerPrice(b.item_code, product.wallet ?? 0, providerOf(b.item_code)?.rule ?? "data_smeplug") });
}
