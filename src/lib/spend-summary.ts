// Spending summary for the account page: what a signed-in customer paid this month and last month, and where it went.
// Pure functions over the orders the account page already loads. Nothing here is stored or sent anywhere.
//
// Only DELIVERED orders count as spending (status "fulfilled"). Orders still being delivered, or refunded,
// are left out of the totals and counted separately, so the numbers match what was actually bought.
// Months are Nigerian time (WAT, UTC+1), the same as statements.

export type SpendOrder = { name: string; amountNgn: number; status: string; at: string };

export type MonthTotal = { key: string; total: number; count: number };
export type BillSpend = { name: string; total: number; count: number };
export type SpendSummary = {
  thisMonth: MonthTotal;
  lastMonth: MonthTotal;
  byBill: BillSpend[];      // this month, biggest first
  pendingCount: number;     // paid but not yet delivered or refunded, across the loaded orders
  refundedCount: number;    // not delivered, refunded (this month)
};

const WAT_MS = 3600_000;

/** "2026-12" for the Nigerian-time calendar month that contains the given instant. */
export function watMonthKey(ms: number): string {
  const d = new Date(ms + WAT_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The month before a "YYYY-MM" key. */
export function previousMonthKey(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const prev = m === 1 ? [y - 1, 12] : [y, m - 1];
  return `${prev[0]}-${String(prev[1]).padStart(2, "0")}`;
}

export function summariseSpend(orders: SpendOrder[], now = Date.now()): SpendSummary {
  const thisKey = watMonthKey(now);
  const lastKey = previousMonthKey(thisKey);
  const thisMonth: MonthTotal = { key: thisKey, total: 0, count: 0 };
  const lastMonth: MonthTotal = { key: lastKey, total: 0, count: 0 };
  const bills = new Map<string, BillSpend>();
  let pendingCount = 0;
  let refundedCount = 0;

  for (const o of orders) {
    const at = Date.parse(o.at);
    if (!Number.isFinite(at)) continue;
    const key = watMonthKey(at);
    const amount = Number(o.amountNgn) || 0;

    if (o.status === "paid" || o.status === "needs_review") { pendingCount++; continue; }
    if (o.status === "failed_refunded") { if (key === thisKey) refundedCount++; continue; }
    if (o.status !== "fulfilled") continue;

    if (key === thisKey) {
      thisMonth.total += amount;
      thisMonth.count++;
      const b = bills.get(o.name) ?? { name: o.name, total: 0, count: 0 };
      b.total += amount;
      b.count++;
      bills.set(o.name, b);
    } else if (key === lastKey) {
      lastMonth.total += amount;
      lastMonth.count++;
    }
  }

  const byBill = Array.from(bills.values()).sort((a, b) => b.total - a.total);
  return { thisMonth, lastMonth, byBill, pendingCount, refundedCount };
}

/** "up 20%", "down 5%", "same as last month", or null when there is nothing to compare with. */
export function comparison(thisTotal: number, lastTotal: number): string | null {
  if (lastTotal <= 0) return null;
  const pct = Math.round(((thisTotal - lastTotal) / lastTotal) * 100);
  if (pct === 0) return "same as last month";
  return pct > 0 ? `up ${pct}% on last month` : `down ${Math.abs(pct)}% on last month`;
}
