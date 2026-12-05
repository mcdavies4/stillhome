// src/lib/pricing-rules.ts
// The price rules and the cached values in force. No database access, so public pages can import it safely.
// pricing-settings.ts (server only) loads and saves the rules and fills this cache.
export type Rule = { pct: number; min: number; max: number };

export const RULE_DEFAULTS: Record<string, Rule> = {
  data_smeplug: { pct: 4, min: 150, max: 1500 },
  data_legitdataway: { pct: 4, min: 150, max: 1500 },
  data_quicklysim: { pct: 4, min: 150, max: 1500 },
  fee_tv: { pct: 1.5, min: 150, max: 300 },
  fee_electricity: { pct: 1.5, min: 200, max: 500 },
};

export const RULE_LABELS: Record<string, string> = {
  data_smeplug: "Data plans sold via SMEPlug",
  data_legitdataway: "Data plans sold via Legitdataway",
  data_quicklysim: "Data plans sold via QuicklySIM",
  fee_tv: "Service fee on TV renewals",
  fee_electricity: "Service fee on electricity",
};

let cache: Record<string, Rule> = {};

/** The rule in force now (saved value, else the built-in default). */
export function rule(key: string): Rule {
  return cache[key] ?? RULE_DEFAULTS[key] ?? { pct: 0, min: 0, max: 0 };
}

export function setRuleCache(next: Record<string, Rule>): void {
  cache = next;
}

/** True once a rule has been saved in the admin (so the saved value overrides any environment setting). */
export function hasSavedRule(key: string): boolean {
  return key in cache;
}

/** Wallet (provider) price per data item, noted whenever a catalogue is built. Lets the admin list show both prices. */
const walletPrices = new Map<string, number>();
export function noteWallet(itemCode: string, wallet: number): void {
  walletPrices.set(itemCode, wallet);
}
export function walletPriceOf(itemCode: string): number | null {
  return walletPrices.get(itemCode) ?? null;
}

/** The fixed naira price set for one item in the admin, or null (it then follows the provider rule). */
export function fixedPriceOf(itemCode: string): number | null {
  const r = cache[`fixed:${itemCode}`];
  return r ? r.min : null;
}

/** Markup price from a provider rule: wallet + pct%, kept between min and max naira. */
export function markupPrice(walletPrice: number, ruleKey: string): number {
  const r = rule(ruleKey);
  const markup = Math.min(r.max, Math.max(r.min, walletPrice * r.pct / 100));
  return Math.round(walletPrice + markup);
}

/**
 * What the customer pays for one data item. A fixed price from the admin wins, but never below the wallet price,
 * so a fixed price can't sell at a loss. Quotes, checkout and vends all call this.
 */
export function customerPrice(itemCode: string, walletPrice: number, ruleKey: string): number {
  const fixed = fixedPriceOf(itemCode);
  if (fixed !== null && fixed >= walletPrice) return Math.round(fixed);
  return markupPrice(walletPrice, ruleKey);
}
