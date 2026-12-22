import { S } from "./fakes/state.ts";
process.env.PAYGRID_SECRET_KEY = "sk_test_x";
const { confirmPaygridPayment } = await import("@/lib/paygrid-process");

let pg: any = null; let calls = 0;
globalThis.fetch = (async (url: string) => {
  calls++;
  if (!pg) return new Response(JSON.stringify({ status: false, message: "Order not found" }), { status: 404 });
  return new Response(JSON.stringify({ status: true, data: pg }), { status: 200 });
}) as any;

const id = () => crypto.randomUUID();
function order(total = 1500, fee = 10, over: any = {}) {
  const o = { id: id(), payment_provider: "paygrid", status: "pending_payment", email: "ada@example.com", amount_ngn: total, service_fee_local: fee, biller_name: "MTN Airtime", paygrid_reference: null, created_at: new Date().toISOString(), ...over };
  S.orders.set(o.id, o); return o;
}
function pgFor(o: any, status: string, receivedNgn: number, extra: any = {}) {
  const amt = Math.round((o.amount_ngn + o.service_fee_local) * 100);
  return { reference: `NLG-${o.id}`, status, mode: "test", amount_kobo: amt, amount_received_kobo: Math.round(receivedNgn * 100), ...extra };
}
const t = (name: string, ok: boolean, info?: any) => { console.log(ok ? "PASS" : "FAIL", name, ok ? "" : JSON.stringify(info)); if (!ok) process.exitCode = 1; };
const reset = () => { S.alerts = []; S.credits = []; S.vends = []; S.vendOutcome = "fulfilled"; S.billsTest = true; };

{ reset(); const o = order(); pg = null;
  const r = await confirmPaygridPayment(o.id); t("no Paygrid order yet -> unpaid, nothing vended", r.state === "unpaid" && S.vends.length === 0, r); }

{ reset(); const o = order(); pg = pgFor(o, "partial", 1000);
  const r = await confirmPaygridPayment(o.id); t("part payment -> still waiting, nothing vended", r.state === "unpaid" && S.vends.length === 0 && o.status === "pending_payment", r); }

{ reset(); const o = order(); pg = pgFor(o, "paid", 1510);
  const r = await confirmPaygridPayment(o.id);
  t("exact payment -> vended once", r.state === "processed" && S.vends.length === 1 && o.status === "fulfilled" && o.paygrid_reference === `NLG-${o.id}`, r);
  const r2 = await confirmPaygridPayment(o.id);
  t("second webhook for the same order -> ignored", r2.state === "already" && S.vends.length === 1, r2); }

{ reset(); const o = order(); pg = pgFor(o, "overpaid", 2010);
  await confirmPaygridPayment(o.id);
  t("overpaid by ₦500 -> vended and ₦500 to wallet", S.vends.length === 1 && S.credits.length === 1 && S.credits[0].amount === 500 && S.credits[0].ref === `pgextra-${o.id}`, S.credits); }

{ reset(); const o = order(); pg = pgFor(o, "paid", 1510); S.vendOutcome = "failed";
  await confirmPaygridPayment(o.id);
  t("delivery fails -> full ₦1,510 back to wallet", S.credits.length === 1 && S.credits[0].amount === 1510 && S.credits[0].ref === `refund-${o.id}` && o.status === "failed_refunded", S.credits); }

{ reset(); const o = order(); pg = pgFor(o, "expired", 700);
  const r = await confirmPaygridPayment(o.id);
  t("short ₦700 then expired -> ₦700 to wallet, nothing vended", S.credits.length === 1 && S.credits[0].amount === 700 && S.vends.length === 0 && o.status === "expired" && S.alerts.length === 1, { r, c: S.credits });
  o.status = "expired"; const r2 = await confirmPaygridPayment(o.id);
  t("short payment handled only once", S.credits.length === 1, r2); }

{ reset(); const o = order(); pg = pgFor(o, "expired", 0);
  const r = await confirmPaygridPayment(o.id); t("expired, nothing sent -> nothing happens", r.state === "unpaid" && S.credits.length === 0 && S.vends.length === 0, r); }

{ reset(); const o = order(); pg = { ...pgFor(o, "paid", 1510), amount_kobo: 100 };
  const r = await confirmPaygridPayment(o.id); t("Paygrid amount differs from order -> held, alert, nothing vended", r.state === "mismatch" && S.vends.length === 0 && S.alerts.length === 1, r); }

{ reset(); const o = order(); pg = pgFor(o, "paid", 1510, { mode: "live" });
  const r = await confirmPaygridPayment(o.id); t("live payment while Nolgic uses a test key -> refused", r.state === "mismatch" && S.vends.length === 0, r); }

{ reset(); const o = order(); pg = pgFor(o, "paid", 1510); S.billsTest = false;
  const r = await confirmPaygridPayment(o.id); t("test payment with live bills provider -> not vended", r.state === "skipped" && S.vends.length === 0 && o.status === "pending_payment", r); }

{ reset(); const o = order(1500, 10, { status: "expired" }); pg = pgFor(o, "paid", 1510);
  const r = await confirmPaygridPayment(o.id); t("paid just after Nolgic marked it expired -> still vended", r.state === "processed" && S.vends.length === 1, r); }

{ reset(); const o = order(1500, 10, { payment_provider: "paystack" }); pg = pgFor(o, "paid", 1510);
  const r = await confirmPaygridPayment(o.id); t("Paystack order is never touched", r.state === "skipped" && S.vends.length === 0, r); }

{ reset(); const o = order(1500, 10, { created_at: new Date(Date.now() - 3 * 3600_000).toISOString() }); pg = pgFor(o, "partial", 1000);
  const r = await confirmPaygridPayment(o.id);
  t("part-paid ₦1,000 and abandoned for 3h -> ₦1,000 to wallet, nothing vended", S.credits.length === 1 && S.credits[0].amount === 1000 && S.vends.length === 0 && o.status === "expired", { r, c: S.credits }); }

{ reset(); const o = order(1500, 10, { created_at: new Date(Date.now() - 60 * 60_000).toISOString() }); pg = pgFor(o, "partial", 1000);
  const r = await confirmPaygridPayment(o.id);
  t("part-paid 1h ago -> still waiting for the rest", r.state === "unpaid" && S.credits.length === 0 && o.status === "pending_payment", r); }

{ reset(); const o = order(1500, 10, { transfer_fee_ngn: 50 }); pg = pgFor({ ...o, amount_ngn: 1550 }, "paid", 1560); S.vendOutcome = "failed";
  const r = await confirmPaygridPayment(o.id);
  t("₦50 transfer fee is part of the total; failed bill refunds all ₦1,560", r.state === "processed" && S.credits[0]?.amount === 1560, { r, c: S.credits }); }

{ reset(); const o = order(1500, 10, { transfer_fee_ngn: 50 }); pg = pgFor(o, "paid", 1510);
  const r = await confirmPaygridPayment(o.id);
  t("Paygrid order without the transfer fee -> held, nothing vended", r.state === "mismatch" && S.vends.length === 0, r); }
