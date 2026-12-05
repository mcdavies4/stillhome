import { NextResponse } from "next/server";
import { adminGate } from "@/lib/admin-auth";
import { RULE_DEFAULTS, RULE_LABELS, loadPricingRules, rule, saveRule } from "@/lib/pricing-settings";
import { sellPrice } from "@/lib/smeplug";
import { promoPct } from "@/lib/ngn-fee";

export const dynamic = "force-dynamic";

const SAMPLES = [500, 1000, 2000, 5000];

// Founder-only: every editable price rule, what it is set to, and what it charges on sample amounts.
export async function GET(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  await loadPricingRules(true);
  const rules = Object.keys(RULE_DEFAULTS).map((key) => {
    const r = rule(key);
    const isData = key.startsWith("data_");
    return {
      key,
      label: RULE_LABELS[key],
      kind: isData ? "data" : "fee",
      ...r,
      isDefault: JSON.stringify(r) === JSON.stringify(RULE_DEFAULTS[key]),
      examples: isData
        ? SAMPLES.map((wallet) => ({ wallet, customer: sellPrice(wallet, key) }))
        : [],
    };
  });
  return NextResponse.json({ rules, promoPct: promoPct() });
}

// Founder-only: save one rule. Body: { key, pct, min, max }.
export async function POST(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  const b = await req.json().catch(() => null);
  if (!b || typeof b.key !== "string") return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const res = await saveRule(b.key, { pct: Number(b.pct), min: Number(b.min), max: Number(b.max) });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
