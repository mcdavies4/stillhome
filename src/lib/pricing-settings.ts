// src/lib/pricing-settings.ts (server only)
// Loads and saves the price rules in pricing_settings. Rules are cached for a minute; until one is saved,
// the built-in default applies. loadPricingRules() is called before any quote, checkout or vend, so the
// price shown and the price charged use the same rule.
import { supabaseAdmin } from "@/lib/supabase";
import { RULE_DEFAULTS, setRuleCache, type Rule } from "@/lib/pricing-rules";

export { rule, RULE_DEFAULTS, RULE_LABELS, type Rule } from "@/lib/pricing-rules";

const TTL_MS = 60_000;
let loadedAt = 0;

/** Refresh the cache from the database (at most once a minute). Never throws: on failure the last good rules stay. */
export async function loadPricingRules(force = false): Promise<void> {
  if (!force && Date.now() - loadedAt < TTL_MS) return;
  try {
    const { data, error } = await supabaseAdmin().from("pricing_settings").select("key,pct,min_ngn,max_ngn");
    if (error) throw error;
    const next: Record<string, Rule> = {};
    for (const r of data ?? []) {
      next[r.key] = { pct: Number(r.pct), min: Number(r.min_ngn), max: Number(r.max_ngn) };
    }
    setRuleCache(next);
    loadedAt = Date.now();
  } catch (e) {
    console.error("[pricing] could not load rules, using last known", (e as any)?.message ?? e);
  }
}

/** Save one rule. Rejects nonsense: negative numbers, a ceiling below the floor, or a percentage over 100. */
export async function saveRule(key: string, r: Rule): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(key in RULE_DEFAULTS)) return { ok: false, error: "Unknown price rule." };
  const { pct, min, max } = r;
  if (![pct, min, max].every((n) => Number.isFinite(n) && n >= 0)) return { ok: false, error: "Use numbers of zero or more." };
  if (pct > 100) return { ok: false, error: "A percentage can't be over 100." };
  if (max < min) return { ok: false, error: "The maximum can't be less than the minimum." };
  const { error } = await supabaseAdmin()
    .from("pricing_settings")
    .upsert({ key, pct, min_ngn: min, max_ngn: max, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: "Could not save. Try again." };
  await loadPricingRules(true);
  return { ok: true };
}

// ───────────── per-product fixed prices ─────────────
// Stored as a row keyed "fixed:<item_code>" (min_ngn holds the naira price). A fixed price can't be below
// the provider's wallet price, and it wins over the provider rule (see customerPrice in pricing-rules.ts).

export async function saveFixedPrice(itemCode: string, fixed: number | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = `fixed:${itemCode}`;
  const db = supabaseAdmin();
  if (fixed === null) {
    const { error } = await db.from("pricing_settings").delete().eq("key", key);
    if (error) return { ok: false, error: "Could not clear the price. Try again." };
  } else {
    if (!Number.isFinite(fixed) || fixed <= 0) return { ok: false, error: "Enter a naira amount above zero." };
    const { error } = await db
      .from("pricing_settings")
      .upsert({ key, pct: 0, min_ngn: Math.round(fixed), max_ngn: Math.round(fixed), updated_at: new Date().toISOString() });
    if (error) return { ok: false, error: "Could not save the price. Try again." };
  }
  await loadPricingRules(true);
  return { ok: true };
}
