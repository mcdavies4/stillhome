"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import GetOnPlay from "@/components/GetOnPlay";
import SaveAfterPay from "@/components/SaveAfterPay";
import ShareReceipt from "@/components/ShareReceipt";
import ReferCard from "@/components/ReferCard";
import PayByTransfer from "@/components/PayByTransfer";
import { supportLink } from "@/lib/support-contact";
import { walletOnly } from "@/lib/wallet-only";

type Order = {
  id: string;
  status: string;
  biller_name: string;
  identifier: string;
  identifier_label: string;
  customer_name: string | null;
  email?: string | null;
  amount_ngn: number;
  amount_gbp_pence: number;
  flw_token: string | null;
  country?: string | null;
  currency?: string | null;
  payment_provider?: string | null;
  service_fee_local?: number | null;
  transfer_fee_ngn?: number | null;
};

type Tone = "wait" | "work" | "ok" | "bad" | "check";
const COPY: Record<string, { title: string; body: string; tone: Tone }> = {
  pending_payment: { title: "Waiting for payment", body: "Complete your payment to continue. This page updates by itself.", tone: "wait" },
  paid: { title: "Payment received. Delivering now", body: "We\u2019re sending it through with the provider. This usually takes a few seconds.", tone: "work" },
  fulfilled: { title: "Delivered", body: "It\u2019s done. Your email receipt is on its way, and if you added their mobile number, so is theirs.", tone: "ok" },
  failed_refunded: { title: "Delivery failed. You\u2019ve been refunded", body: "The provider didn\u2019t accept this payment, so we\u2019ve refunded you in full. It can take a few working days to show on your statement. Check the details and try again.", tone: "bad" },
  needs_review: { title: "Payment received. We\u2019re confirming delivery", body: "The provider hasn\u2019t confirmed this one yet, so we\u2019re checking it by hand. It will either be delivered or refunded to you in full. Your money is safe.", tone: "check" },
  expired: { title: "This order expired", body: "The payment window closed before payment. If you haven\u2019t paid, nothing was taken and you can start a new order any time. If you did pay, this page will update on its own.", tone: "wait" },
  refund_failed: { title: "We need to fix something", body: "Delivery failed and the automatic refund didn\u2019t go through. We\u2019ve been alerted. Email us with your order number and we\u2019ll sort it out straight away.", tone: "bad" },
};

const TONE: Record<Tone, { text: string; ring: string }> = {
  wait: { text: "text-haze", ring: "bg-sunk text-haze" },
  work: { text: "text-paper", ring: "bg-cta/20 text-tungsten" },
  ok: { text: "text-paper", ring: "bg-ok/15 text-ok" },
  bad: { text: "text-paper", ring: "bg-bad/15 text-bad" },
  check: { text: "text-paper", ring: "bg-cta/20 text-tungsten" },
};

// Where the order is on its way: paid → delivering → delivered.
function track(status: string): { label: string; state: "done" | "now" | "todo" | "bad" }[] {
  const s = (a: "done" | "now" | "todo" | "bad", b: "done" | "now" | "todo" | "bad", c: "done" | "now" | "todo" | "bad") => [
    { label: "Payment", state: a }, { label: "Delivery", state: b }, { label: status === "failed_refunded" || status === "refund_failed" ? "Refund" : "Done", state: c },
  ];
  switch (status) {
    case "pending_payment": return s("now", "todo", "todo");
    case "paid": return s("done", "now", "todo");
    case "needs_review": return s("done", "now", "todo");
    case "fulfilled": return s("done", "done", "done");
    case "failed_refunded": return s("done", "bad", "done");
    case "refund_failed": return s("done", "bad", "bad");
    default: return [];
  }
}

// Group a 20-digit electricity token as 4-4-4-4-4 so it's easy to read out and type in.
const groupToken = (t: string) => (/^\d{16,24}$/.test(t) ? t.replace(/(\d{4})(?=\d)/g, "$1 ") : t);

const expectsToken = (o: Order) =>
  /(ELECTRIC|DISCO|PREPAID|METER|TOPUP|TOP UP)/i.test(`${o.biller_name} ${o.identifier_label}`);

// Pays this order from the signed-in customer's wallet. The server checks the session, the PIN and that the order is theirs.
function WalletPay({ orderId, total }: { orderId: string; total: number }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function pay() {
    if (busy || pin.length !== 4) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/orders/pay-wallet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: orderId, pin }) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) throw new Error("Your sign-in has expired or isn't on this browser. Sign in again below, then enter your PIN.");
      if (!r.ok) throw new Error(d.error || "We couldn't take that payment. Please try again.");
      setPin("");
      // The page keeps checking the order, so it moves to "Payment received" by itself.
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="mt-6 rounded-2xl border border-line p-5">
      <p className="font-display font-bold">Pay from your Nolgic wallet</p>
      <p className="mt-1 text-sm text-haze">Pay ₦{Math.round(total).toLocaleString("en-NG")} with your 4-digit wallet PIN. You need to be signed in.</p>
      <label htmlFor="order-wallet-pin" className="mt-3 block text-sm font-semibold text-paper">Wallet PIN</label>
      <input id="order-wallet-pin" type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={4} value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        className="mt-2 w-full h-12 rounded-xl bg-sunk px-4 text-paper text-center text-xl tracking-[0.5em] num" placeholder="••••" />
      {err && <p className="mt-2 text-sm text-bad" role="alert">{err}</p>}
      {err && err.includes("sign-in") && (
        <a href={`/account?next=${encodeURIComponent(`/order/${orderId}`)}`} className="mt-2 inline-flex h-10 items-center rounded-xl border border-line px-4 font-display font-bold text-paper hover:brightness-110">Sign in again</a>
      )}
      <button type="button" onClick={pay} disabled={busy || pin.length !== 4}
        className="mt-3 w-full h-14 rounded-2xl bg-cta text-oncta font-display font-bold text-lg hover:brightness-105 disabled:opacity-40 num">
        {busy ? "Paying from your wallet…" : "Pay from wallet"}
      </button>
      <p className="mt-3 text-sm text-haze">Not signed in? <a href={`/account?next=${encodeURIComponent(`/order/${orderId}`)}`} className="text-tungsten font-semibold underline">Sign in first</a>.</p>
      <p className="mt-2 text-sm text-haze">Forgot your PIN? <a href="/account#wallet-pin" className="text-tungsten font-semibold underline">Reset it</a>.</p>
    </div>
  );
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const tokenPolls = useRef(0);
  const [copied, setCopied] = useState(false);

  const [missing, setMissing] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let stop = false;
    let fails = 0;
    async function poll() {
      let r: Response;
      try {
        r = await fetch(`/api/orders?id=${id}`, { cache: "no-store" });
      } catch {
        // A dropped connection must not end the page: try again, and say so if it keeps failing.
        if (stop) return;
        fails += 1;
        if (fails >= 3) setSlow(true);
        setTimeout(poll, Math.min(3000 + fails * 1500, 10000));
        return;
      }
      if (stop) return;
      if (r.status === 404 || r.status === 400) { setMissing(true); return; }
      if (!r.ok) {
        fails += 1;
        if (fails >= 3) setSlow(true);
        if (fails < 20) setTimeout(poll, Math.min(3000 + fails * 1500, 10000));
        return;
      }
      const d: Order = await r.json().catch(() => null as any);
      if (!d || typeof d.id !== "string") { setMissing(true); return; }
      fails = 0; setSlow(false);
      if (stop) return;
      setOrder(d);

      const inFlight = ["paid", "pending_payment"].includes(d.status);
      // Keep polling briefly for a late electricity token (server re-queries
      // FLW on each poll) — up to ~1 minute, then the email/cron takes over.
      const awaitingToken =
        d.status === "fulfilled" && !d.flw_token && expectsToken(d) && tokenPolls.current < 20;
      if (awaitingToken) tokenPolls.current += 1;

      if (inFlight || awaitingToken) setTimeout(poll, 3000);
    }
    poll();
    return () => { stop = true; };
  }, [id]);

  if (!order && missing) {
    return (
      <main id="content" className="max-w-xl mx-auto px-5 pt-16 pb-24">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">We can&apos;t find this order</h1>
        <p className="mt-3 text-haze">The link may be incomplete or mistyped. If you paid, your receipt email has the right link, or we can email your orders to you.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/find-order" className="inline-flex items-center h-12 px-5 rounded-xl bg-cta text-oncta font-semibold">Find my order</Link>
          <Link href="/" className="inline-flex items-center h-12 px-5 rounded-xl border border-line font-semibold">Back to Nolgic</Link>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main id="content" className="max-w-xl mx-auto px-5 pt-16 pb-24" aria-busy="true">
        <div className="h-14 w-14 rounded-full bg-sunk" />
        <div className="h-8 w-3/4 rounded-lg bg-sunk mt-6" />
        <div className="h-4 w-full rounded bg-sunk mt-4" />
        <div className="h-4 w-2/3 rounded bg-sunk mt-2" />
        <p className="sr-only">Loading order…</p>
        {slow ? <p role="status" className="mt-6 text-sm text-haze">Your connection looks slow. We are still trying.</p> : null}
      </main>
    );
  }

  const c = COPY[order.status] ?? COPY.paid;
  const tone = TONE[c.tone];
  // Naira orders (paid through Paystack or Flutterwave) were charged in ₦ (amount + fee); everything else in £.
  const sym = order.currency === "GHS" ? "₵" : "₦";
  const chargedText =
    order.payment_provider === "paystack" || order.payment_provider === "flutterwave" || order.payment_provider === "paygrid"
      ? `₦${(Number(order.amount_ngn) + Number(order.service_fee_local ?? 0) + Number((order as { transfer_fee_ngn?: number }).transfer_fee_ngn ?? 0)).toLocaleString("en-NG")}`
      : `£${(order.amount_gbp_pence / 100).toFixed(2)}`;
  const tokenPending = order.status === "fulfilled" && !order.flw_token && expectsToken(order);
  const steps = track(order.status);
  const needsHelp = ["needs_review", "refund_failed", "failed_refunded"].includes(order.status);
  const orderNo = order.id.slice(0, 8);
  const wa = supportLink({ orderNo, status: c.title, item: order.biller_name.replace(/\s+VTU$/i, "") });

  async function copyToken() {
    if (!order?.flw_token) return;
    const raw = order.flw_token.replace(/\s+/g, "");
    try {
      await navigator.clipboard.writeText(raw);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = raw; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main id="content" className="max-w-xl mx-auto px-5 pt-10 sm:pt-16 pb-24">
      <div className={`w-14 h-14 rounded-full flex items-center justify-center ${tone.ring}`} aria-hidden="true">
        {c.tone === "ok" && <svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        {c.tone === "work" && <svg className="spin" width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 00-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>}
        {c.tone === "wait" && <svg width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>}
        {c.tone === "check" && <svg width="26" height="26" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.6" /><path d="M16 16l5 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>}
        {c.tone === "bad" && <svg width="26" height="26" viewBox="0 0 24 24"><path d="M12 7v6M12 17.2v.1" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>}
      </div>

      <h1 className={`font-display font-bold text-3xl sm:text-4xl leading-tight tracking-tight mt-6 ${tone.text}`} role="status">
        {c.title}
      </h1>
      <p className="text-haze mt-3 text-lg leading-relaxed">{c.body}</p>

      {steps.length > 0 && (
        <ol className="mt-8 flex items-center gap-2 text-sm font-medium" aria-label="Order progress">
          {steps.map((st, n) => (
            <li key={n} className="flex items-center gap-2 flex-1 last:flex-none">
              <span className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                st.state === "done" ? "bg-ok text-white" : st.state === "now" ? "bg-cta text-oncta" : st.state === "bad" ? "bg-bad text-white" : "bg-sunk text-haze"
              }`}>
                {st.state === "done" ? <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg> : st.state === "bad" ? "!" : n + 1}
              </span>
              <span className={st.state === "todo" ? "text-haze" : "text-paper"}>{st.label}</span>
              {n < steps.length - 1 && <span className={`h-px flex-1 ${st.state === "done" ? "bg-ok/50" : "bg-line"}`} aria-hidden="true" />}
            </li>
          ))}
        </ol>
      )}

      {order.flw_token && (
        <div className="relative mt-8 overflow-hidden rounded-[28px] text-[#F5F2E9] p-6 sm:p-7 bg-[linear-gradient(135deg,#1d2a6b_0%,#121a45_55%,#0b1026_100%)] ring-1 ring-white/10 shadow-[0_24px_60px_-20px_rgba(29,42,107,0.8)]">
          <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-[#FFB627]/25 blur-3xl" />
          <p className="relative text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C9CEE5]/70">Meter token</p>
          <p className="font-mono font-medium text-[1.65rem] sm:text-3xl tracking-[0.08em] leading-snug break-words mt-2 text-[#FFB627] flicker num" aria-label={`Token ${order.flw_token.split("").join(" ")}`}>
            {groupToken(order.flw_token)}
          </p>
          <div className="relative flex items-center justify-between gap-4 mt-5">
            <p className="text-sm text-[#C9CEE5] leading-snug">Enter this on the prepaid meter to load the units.</p>
            <button type="button" onClick={copyToken}
              className="shrink-0 h-11 px-5 rounded-xl bg-[#FFB627] text-[#0B1026] font-display font-bold hover:brightness-105 active:brightness-95">
              {copied ? "Copied" : "Copy token"}
            </button>
          </div>
        </div>
      )}

      {tokenPending && (
        <div className="mt-8 rounded-2xl border border-line bg-panel p-5">
          <p className="font-display font-bold">Your token is being issued</p>
          <p className="text-haze text-sm leading-relaxed mt-1.5">
            It usually appears here within a minute. We&rsquo;ll also email it to you the moment it lands, so
            it&rsquo;s safe to close this page.
          </p>
        </div>
      )}

      <div className="mt-8 rounded-[28px] ring-1 ring-line bg-panel shadow-card">
        <dl className="p-5 sm:p-6 space-y-3 text-[15px]">
          <Row k="Service" v={order.biller_name.replace(/\s+VTU$/i, "")} />
          <Row k={order.identifier_label} v={order.identifier} num />
          {order.customer_name && <Row k="Account name" v={order.customer_name} />}
          <Row k="Amount" v={`${sym}${Number(order.amount_ngn).toLocaleString("en-NG")}`} num />
        </dl>
        <div className="tear bg-sunk rounded-b-3xl p-5 sm:p-6 space-y-3 text-[15px]">
          <dl className="space-y-3">
            <div className="flex justify-between items-baseline gap-4">
              <dt className="font-semibold">You paid</dt>
              <dd className="font-display font-bold text-2xl num">{chargedText}</dd>
            </div>
            <Row k="Order number" v={orderNo} mono />
          </dl>
        </div>
      </div>

      {walletOnly() && order.status === "pending_payment" && (order.currency ?? "NGN") === "NGN" && (
        <WalletPay orderId={order.id} total={Number(order.amount_ngn) + Number(order.service_fee_local ?? 0)} />
      )}

      {order.status === "pending_payment" && (order.currency ?? "NGN") === "NGN" &&
        (order.payment_provider === "paygrid" || (!walletOnly() && order.payment_provider === "flutterwave")) && (
        <PayByTransfer
          orderId={order.id}
          provider={order.payment_provider === "paygrid" ? "paygrid" : "flutterwave"}
          autoStart={typeof window !== "undefined" && new URLSearchParams(window.location.search).get("pay") === "transfer"}
        />
      )}

      {order.status === "fulfilled" && (
        <div className="mt-6 rounded-2xl border border-line p-5">
          <p className="text-haze text-sm leading-relaxed">
            {order.email ? <>We emailed your receipt{order.flw_token ? " and token" : ""} to <span className="text-paper font-medium">{maskEmail(order.email)}</span>. </> : null}
            Missed it, or typed the wrong email? Write to{" "}
            <a className="text-tungsten underline underline-offset-2" href={`mailto:nolgichq@gmail.com?subject=${encodeURIComponent("Order " + orderNo)}`}>nolgichq@gmail.com</a>{" "}
            with order number <span className="font-mono text-paper">{orderNo}</span> and we&rsquo;ll send it again.
            Or <a className="text-tungsten underline underline-offset-2" href="/find-order">get your orders emailed again</a>.
          </p>
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex h-11 px-5 items-center rounded-xl border border-paper/25 font-semibold hover:bg-sunk">Message us on WhatsApp</a>}
        </div>
      )}

      {order.status === "fulfilled" && (
        <ShareReceipt order={{ biller_name: order.biller_name, identifier: order.identifier, identifier_label: order.identifier_label, amount_ngn: order.amount_ngn, flw_token: order.flw_token, customer_name: order.customer_name }} />
      )}

      {(order.status === "fulfilled" || order.status === "failed_refunded" || order.status === "refunded") && (
        <a href={`/api/receipt?id=${order.id}`} className="mt-4 inline-flex h-11 px-5 items-center rounded-xl border border-paper/25 font-semibold hover:bg-sunk">Download receipt (PDF)</a>
      )}

      {order.status === "fulfilled" && <SaveAfterPay billerName={order.biller_name} identifier={order.identifier} />}
      {order.status === "fulfilled" && <ReferCard orderId={order.id} />}
      {order.status === "fulfilled" && process.env.NEXT_PUBLIC_RECURRING_ENABLED === "1" && (
        <p className="mt-4 text-sm text-haze">
          Paying this bill every month? <a className="underline underline-offset-4 text-ink" href="/plans">See, pause or cancel your monthly payments</a>.
        </p>
      )}
      {order.status === "fulfilled" && process.env.NEXT_PUBLIC_RECURRING_ENABLED === "1" && /dstv|gotv|startimes|electric|ekedc|ikedc|eedc|aedc|kedco|phed|ibadan/i.test(order.biller_name ?? "") && (
        <div className="mt-4 rounded-2xl border border-line p-5">
          <p className="font-display font-bold">Keep this bill paid?</p>
          <p className="text-haze text-sm leading-relaxed mt-1">Set up a monthly payment for the same meter or smartcard. You can pause or cancel it any time.</p>
          <a className="inline-block mt-3 underline underline-offset-4 text-ink" href="/#pay">Set up monthly payments</a>
        </div>
      )}

      {order.status === "fulfilled" && (
        <div className="mt-4 rounded-2xl border border-line p-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex-1 min-w-[12rem]">
            <p className="font-display font-bold">Paying again next month?</p>
            <p className="text-haze text-sm leading-relaxed mt-1">The Nolgic app keeps your order history and remembers your email.</p>
          </div>
          <GetOnPlay place="order" />
        </div>
      )}

      {needsHelp && (
        <div className="mt-6 rounded-2xl border border-line p-5">
          <p className="font-display font-bold">Need to talk to us?</p>
          <p className="text-haze text-sm leading-relaxed mt-1.5">
            Email <a className="text-tungsten underline underline-offset-2" href={`mailto:nolgichq@gmail.com?subject=${encodeURIComponent("Order " + orderNo)}`}>nolgichq@gmail.com</a> and
            quote order number <span className="font-mono text-paper">{orderNo}</span>.
          </p>
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-4 mr-2 inline-flex h-11 px-5 items-center rounded-xl border border-paper/25 font-semibold hover:bg-sunk">Message us on WhatsApp</a>}
          {order.status === "needs_review" && (
            <button type="button" onClick={() => window.location.reload()}
              className="mt-4 h-11 px-5 rounded-xl border border-paper/25 font-semibold hover:bg-sunk">
              Check again
            </button>
          )}
        </div>
      )}

      <Link href="/" className="mt-10 h-12 flex items-center justify-center rounded-xl border border-paper/25 font-semibold hover:bg-sunk">
        Make another payment
      </Link>
    </main>
  );
}

/** ab***@gmail.com: enough for the buyer to recognise it, not enough to expose it to someone holding the link. */
function maskEmail(e: string): string {
  const [name, domain] = e.split("@");
  if (!domain) return e;
  return `${name.slice(0, Math.min(2, name.length))}***@${domain}`;
}

function Row({ k, v, num, mono }: { k: string; v: string; num?: boolean; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-6">
      <dt className="text-haze">{k}</dt>
      <dd className={`text-right break-all ${num ? "num" : ""} ${mono ? "font-mono" : ""}`}>{v}</dd>
    </div>
  );
}
