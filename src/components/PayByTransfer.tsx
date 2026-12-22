"use client";

// Shows a one-time bank account for a pending naira order.
//   provider "paygrid"     -> Paygrid (the money lands in Nolgic's own bank account; part payments are topped up)
//   provider "flutterwave" -> Flutterwave temporary account (older rail, kept as a fallback)
// The order page refreshes itself, so once the transfer is confirmed the status changes on its own.

import { useEffect, useRef, useState } from "react";

type Acct = {
  accountNumber: string;
  accountName?: string;
  bankName: string;
  amountNgn: number;
  receivedNgn?: number;
  stillOwedNgn?: number;
  status?: string;
  expiresAt: string | null;
  testCheckoutUrl?: string | null;
};

const naira = (n: number) => `₦${Number(n).toLocaleString("en-NG")}`;
const parseTime = (s: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(" ", "T") + "Z");

export default function PayByTransfer({ orderId, autoStart, provider = "flutterwave" }: { orderId: string; autoStart?: boolean; provider?: "paygrid" | "flutterwave" }) {
  const [acct, setAcct] = useState<Acct | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const endpoint = provider === "paygrid" ? "/api/paygrid/transfer-account" : "/api/flutterwave/transfer-account";

  async function load(quiet = false) {
    if (!quiet) { setBusy(true); setErr(null); }
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) });
      const d = await r.json();
      if (!r.ok) { if (!quiet) setErr(d.error ?? "Couldn't create a bank account. Please try again."); }
      else setAcct(d as Acct);
    } catch {
      if (!quiet) setErr("Couldn't reach Nolgic. Check your connection and try again.");
    } finally {
      if (!quiet) setBusy(false);
    }
  }

  useEffect(() => {
    if (autoStart) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  // Paygrid: refresh every 10s so a part payment shows what's left, and the countdown stays right.
  useEffect(() => {
    if (!acct || provider !== "paygrid") return;
    timer.current = setInterval(() => { setNow(Date.now()); load(true); }, 10_000);
    return () => { if (timer.current) clearInterval(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acct?.accountNumber, provider]);

  function copy(text: string, what: string) {
    navigator.clipboard?.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  }

  const expires = acct?.expiresAt ? parseTime(acct.expiresAt) : null;
  const expired = !!expires && expires.getTime() < now;
  const owed = acct?.stillOwedNgn && acct.stillOwedNgn > 0 && (acct.receivedNgn ?? 0) > 0 ? acct.stillOwedNgn : null;
  const toSend = owed ?? acct?.amountNgn ?? 0;
  const minsLeft = expires ? Math.max(0, Math.ceil((expires.getTime() - now) / 60_000)) : null;

  return (
    <div className="mt-6 rounded-2xl border border-line p-5">
      <p className="font-display font-bold">Pay by bank transfer</p>
      {!acct && (
        <>
          <p className="text-haze text-sm leading-relaxed mt-1.5">
            Get an account number for this exact amount and transfer from your own bank app. No card fee. Your order is completed as soon as the transfer arrives.
          </p>
          <button type="button" onClick={() => load()} disabled={busy}
            className="mt-4 h-11 px-5 rounded-xl bg-tungsten text-white dark:text-night font-bold disabled:opacity-60">
            {busy ? "Getting your account…" : "Get account number"}
          </button>
        </>
      )}
      {err && <p className="mt-3 text-sm text-red-500" role="alert">{err}</p>}
      {acct && !expired && (
        <div className="mt-4 space-y-3 text-[15px]">
          {owed && (
            <p className="rounded-xl bg-sunk p-3 text-sm" role="status">
              We&rsquo;ve received {naira(acct.receivedNgn ?? 0)}. Send the remaining <strong>{naira(owed)}</strong> to the same account to finish.
            </p>
          )}
          <div className="flex justify-between gap-4"><span className="text-haze">Bank</span><span className="text-right">{acct.bankName}</span></div>
          {acct.accountName && (
            <div className="flex justify-between gap-4"><span className="text-haze">Account name</span><span className="text-right">{acct.accountName}</span></div>
          )}
          <div className="flex justify-between items-center gap-4">
            <span className="text-haze">Account number</span>
            <span className="font-mono text-xl font-bold">{acct.accountNumber}</span>
          </div>
          <div className="flex justify-between gap-4"><span className="text-haze">{owed ? "Send now" : "Amount"}</span><span className="font-bold">{naira(toSend)}</span></div>
          {minsLeft !== null && (
            <div className="flex justify-between gap-4"><span className="text-haze">Valid for</span><span>{minsLeft} min</span></div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => copy(acct.accountNumber, "acct")}
              className="h-11 px-5 rounded-xl border border-paper/25 font-semibold hover:bg-sunk">
              {copied === "acct" ? "Copied" : "Copy account number"}
            </button>
            <button type="button" onClick={() => copy(String(toSend), "amt")}
              className="h-11 px-5 rounded-xl border border-paper/25 font-semibold hover:bg-sunk">
              {copied === "amt" ? "Copied" : "Copy amount"}
            </button>
          </div>
          <p className="text-haze text-xs leading-relaxed">
            {provider === "paygrid"
              ? "Send exactly this amount. If you send too little, send the rest to the same account. Anything extra, or a transfer that can't complete the order, goes into your Nolgic wallet."
              : "Send exactly this amount. A different amount, or a transfer after the time above, can't be matched to this order."}
          </p>
          {acct.testCheckoutUrl && (
            <p className="text-xs rounded-lg bg-sunk p-2.5">
              Test mode: <a href={acct.testCheckoutUrl} target="_blank" rel="noreferrer" className="underline font-semibold">open Paygrid&rsquo;s test page</a> and press Simulate to pretend the transfer arrived.
            </p>
          )}
        </div>
      )}
      {acct && expired && (
        <p className="mt-3 text-sm">This account has expired. Start a new order from the home page to get another one.</p>
      )}
    </div>
  );
}
