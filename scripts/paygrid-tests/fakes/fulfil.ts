import { S } from "./state";
export async function fulfilClaimedOrder(order: any, hooks: any) {
  S.vends.push(order.id);
  if (S.vendOutcome === "failed") { await hooks.refund(); S.orders.get(order.id).status = "failed_refunded"; return { outcome: "refunded" }; }
  S.orders.get(order.id).status = "fulfilled"; return { outcome: "fulfilled" };
}
