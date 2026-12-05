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
