// Daily safety net for Paygrid transfers: re-checks recent unpaid Paygrid orders, so a missed webhook or a customer
// who closed the page is still vended, and a part payment that was never finished goes back to the customer's wallet.

import { supabaseAdmin } from "@/lib/supabase";
import { paygridConfigured } from "@/lib/paygrid";
import { confirmPaygridPayment } from "@/lib/paygrid-process";

export async function sweepPaygrid(): Promise<{ checked: number; processed: number }> {
  if (!paygridConfigured()) return { checked: 0, processed: 0 };
  const since = new Date(Date.now() - 3 * 86400_000).toISOString();
  const { data } = await supabaseAdmin()
    .from("orders")
    .select("id")
    .eq("payment_provider", "paygrid")
    .in("status", ["pending_payment", "expired"])
    .is("paygrid_reference", null)
    .gte("created_at", since)
    .limit(200);
  let processed = 0;
  for (const o of data ?? []) {
    try {
      const r = await confirmPaygridPayment(o.id);
      if (r.state === "processed" || r.outcome === "credited") processed++;
    } catch (e) {
      console.error("[paygrid-sweep]", o.id, (e as Error)?.message ?? e);
    }
  }
  return { checked: data?.length ?? 0, processed };
}
