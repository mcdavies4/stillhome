"use client";
import UpcomingBoard from "@/components/UpcomingBoard";

// /plans — see, pause, resume or cancel every monthly payment set up with one email.
// Opened from a sign-in link (?token=…). Without a token, asks for the email and sends a link.

import { useEffect, useRef, useState } from "react";

type Plan = {
  id: string;
  biller_name: string;
  identifier: string;
  identifier_label: string;
  customer_name: string | null;
  amount_ngn: number;
  status: "active" | "on_hold" | "needs_action" | "paused";
  next_run_on: string | null;
  card_last4: string | null;
  card_brand: string | null;
  failures: number;
  pending_amount_ngn: number | null;
  history: { at: string; order_id: string | null; amount_ngn: number | null; fee_ngn: number | null }[];
};

const NAIRA = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const DATE = (ymd: string | null) =>
  ymd ? new Date(`${ymd}T12:00:00+01:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }) : "";

const STATUS: Record<Plan["status"], string> = {
  active: "Active",
  on_hold: "Paused",
  needs_action: "Action needed",
  paused: "Paused after failed payments",
};

const FIELD = "h-12 w-full rounded-xl bg-sunk border border-line px-4 text-paper placeholder:text-haze focus:outline-none focus:ring-2 focus:ring-cta/60";
const NOTE = "mt-4 rounded-2xl bg-ok/10 ring-1 ring-ok/40 px-4 py-3 font-semibold leading-relaxed text-ok";

export default function PlansPage() {
  const [token, setToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [owner, setOwner] = useState<string | null>(null);
  // Plans statuses that still have a card on file, so "replace card" makes sense.
  const noticeRef = useRef<HTMLDivElement>(null);

  // Bring the confirmation into view, so it is never missed below the fold.
  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [notice]);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("token");
    setToken(t);
    setChecked(true);
    if (t) load(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load(t: string) {
    const res = await fetch(`/api/plans?token=${encodeURIComponent(t)}`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error ?? "This link is not valid."); setPlans(null); return; }
    setOwner(data.email);
    setPlans(data.plans);
  }

  async function requestLink(e?: React.FormEvent) {
    e?.preventDefault();
    const clean = email.trim().toLowerCase();
    setError(null); setNotice(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) { setError("Enter the email you paid with, for example name@example.com."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", email: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? `Something went wrong (code ${res.status}). Try again.`); return; }
      setNotice(data.message);
    } catch {
      setError("Could not reach Nolgic. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function act(plan: Plan, action: "pause" | "resume" | "cancel" | "approve_price") {
    if (action === "cancel" && !window.confirm(`Cancel the monthly payment for ${plan.biller_name}? This can't be undone.`)) return;
    if (action === "approve_price" && !window.confirm(`Approve the new price of ${NAIRA(plan.pending_amount_ngn ?? 0)} for ${plan.biller_name}? We'll charge it from your next charge date.`)) return;
    setBusy(true); setError(null);
    const res = await fetch("/api/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "act", token, planId: plan.id, do: action }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Could not change this plan."); if (action === "approve_price") load(token!); return; }
    setPlans(data.plans);
    setDone(
      action === "pause" ? `${plan.biller_name} is paused. We won't charge it until you resume. We've emailed you a confirmation.`
      : action === "resume" ? `${plan.biller_name} is back on. We've emailed you the next charge date.`
      : action === "approve_price" ? `New price approved for ${plan.biller_name}. We'll charge it from your next charge date.`
      : `${plan.biller_name} is cancelled. We've emailed you a confirmation.`
    );
  }

  const shell = (children: React.ReactNode) => (
    <main className="mx-auto max-w-xl px-5 pt-10 pb-28 sm:pt-16">
      <p className="text-sm font-semibold text-haze">Nolgic</p>
      <h1 className="mt-1 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Monthly payments</h1>
      {children}
    </main>
  );

  if (!checked) return shell(null);

  // No link yet: ask for the email.
  if (!token) {
    return shell(
      <>
        <p className="mt-4 text-lg leading-relaxed text-haze">Enter the email you used at checkout. We&rsquo;ll send a link to see, pause or cancel your monthly payments.</p>
        <form onSubmit={requestLink} noValidate className="mt-6 grid gap-3 sm:flex">
          <input
            type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com" aria-label="Email"
            className={`${FIELD} sm:flex-1`}
          />
          <button type="button" onClick={() => requestLink()} disabled={busy}
            className="h-12 rounded-xl bg-cta px-6 font-display font-bold text-oncta disabled:opacity-50">
            {busy ? "Sending…" : "Send me a link"}
          </button>
        </form>
        {notice && (
          <div ref={noticeRef} role="status" className={NOTE}>✓ {notice}</div>
        )}
        {error && <p role="alert" className="mt-4 text-bad">{error}</p>}
      </>
    );
  }

  // Link opened: show plans.
  if (plans === null) {
    return shell(error
      ? <p role="alert" className="mt-6 text-bad">{error} <a href="/plans" className="font-bold text-cta underline underline-offset-4">Request a new link</a></p>
      : <p className="mt-6 text-haze">Loading…</p>);
  }

  const live = plans.filter((p) => p.status !== "paused");

  return shell(
    <>
      <p className="mt-4 leading-relaxed text-haze">Signed in as <b className="text-paper">{owner}</b>. Pausing skips the next charge. You can restart any time.</p>
      {done && <div role="status" className={NOTE}>✓ {done}</div>}
      {plans.length === 0 && <p className="mt-8 text-haze">You have no monthly payments set up.</p>}
      <ul className="mt-6 grid list-none gap-4 p-0">
        {plans.map((p) => (
          <li key={p.id} className="rounded-[28px] bg-panel p-5 ring-1 ring-line shadow-card sm:p-6">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <div className="font-display text-lg font-bold">{p.biller_name}</div>
                <div className="mt-1 text-haze">{p.identifier_label} <span className="num">{p.identifier}</span>{p.customer_name ? ` · ${p.customer_name}` : ""}</div>
              </div>
              <div className="text-right">
                <div className="num font-bold">{NAIRA(p.amount_ngn)} a month</div>
                <div className={`mt-1 text-sm ${p.status === "needs_action" ? "text-bad" : "text-haze"}`}>{STATUS[p.status]}</div>
              </div>
            </div>
            <div className="mt-3 text-sm text-haze">
              {p.status === "active" && p.next_run_on && <>Next charge: {DATE(p.next_run_on)}</>}
              {p.status === "on_hold" && <>No charges until you resume.</>}
              {p.status === "needs_action" && p.pending_amount_ngn && <>The price changed from {NAIRA(p.amount_ngn)} to <b className="text-paper">{NAIRA(p.pending_amount_ngn)}</b>. Approve it to keep this payment going. Nothing is charged at the new price until you do.</>}
              {p.status === "needs_action" && !p.pending_amount_ngn && <>We need you to check your email from Nolgic before the next charge.</>}
              {p.status === "paused" && <>Paused after {p.failures} failed payments. Resume to try again.</>}
              {p.card_last4 && <> · Card ending {p.card_last4}</>}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {p.status === "needs_action" && p.pending_amount_ngn && <Btn onClick={() => act(p, "approve_price")} disabled={busy}>Approve {NAIRA(p.pending_amount_ngn)}</Btn>}
              {p.status === "active" && <Btn onClick={() => act(p, "pause")} disabled={busy}>Pause</Btn>}
              {(p.status === "on_hold" || p.status === "paused") && <Btn onClick={() => act(p, "resume")} disabled={busy}>Resume</Btn>}
              <Btn onClick={() => act(p, "cancel")} disabled={busy} danger>Cancel</Btn>
            </div>
            <p className="mt-3 text-sm text-haze">
              Changed card? <a href="/#pay" className="font-bold text-paper underline underline-offset-4">Pay this bill once with your new card</a> and tick &ldquo;Repeat monthly&rdquo;. Your old plan for this bill is replaced automatically.
            </p>
            {p.history.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <div className="mb-2 text-sm font-bold">Past charges</div>
                <ul className="grid list-none gap-1 p-0 text-sm">
                  {p.history.map((h, i) => (
                    <li key={i} className="flex justify-between gap-2">
                      <span>{new Date(h.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" })}{h.amount_ngn ? ` · ${NAIRA(h.amount_ngn + (h.fee_ngn ?? 0))}` : ""}</span>
                      {h.order_id && <a href={`/order/${h.order_id}`} className="font-bold text-cta underline underline-offset-4">Receipt</a>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-4 text-bad">{error}</p>}
      <UpcomingBoard plans={plans} />

      <p className="mt-6 text-sm text-haze">
        <a href="/#pay" className="font-bold text-paper underline underline-offset-4">Add another monthly bill</a> · pay with card and tick &ldquo;Repeat monthly&rdquo;.
      </p>
      {live.length > 0 && <p className="mt-6 text-sm text-haze">We&rsquo;ll email you a day before each charge.</p>}
    </>
  );
}

function Btn({ children, onClick, disabled, danger }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button" onClick={onClick} disabled={disabled}
      className={`h-10 rounded-xl px-4 text-sm font-bold disabled:opacity-50 ${danger ? "border border-bad text-bad hover:bg-bad/10" : "border border-line text-paper hover:bg-sunk"}`}
    >
      {children}
    </button>
  );
}
