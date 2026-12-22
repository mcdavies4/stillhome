"use client";
import UpcomingBoard from "@/components/UpcomingBoard";

import Link from "next/link";
import { bankFundingOnly } from "@/lib/wallet-only";
import { useCallback, useEffect, useState } from "react";
import { readSaved, tail, writeSaved, type Saved } from "@/lib/saved";
import { track } from "@/lib/track";
import { ACCT_EMAIL_KEY } from "@/lib/account-client";
import { recentMonths } from "@/lib/statement-months";
import { comparison, summariseSpend } from "@/lib/spend-summary";

type Order = { id: string; name: string; tail: string; amountNgn: number; status: string; statusText: string; at: string };
type MonthlyPlan = { id: string; biller_name: string; identifier: string; identifier_label: string; amount_ngn: number; pending_amount_ngn: number | null; status: string; next_run_on: string | null; card_last4: string | null };
type FamilyLink = { id: string; sponsorEmail: string; dependantEmail: string; status: "invited" | "active" | "paused" | "removed"; monthlyCapNgn: number; sentThisMonthNgn: number; role: "sponsor" | "dependant" };
type Me = { email: string; orders: Order[]; saved: Saved[]; plans?: MonthlyPlan[]; family?: FamilyLink[] };
const FAMILY_STATUS: Record<string, string> = { invited: "Invite sent, not accepted yet", active: "Active", paused: "Paused" };

const PLAN_STATUS: Record<string, string> = { active: "Active", on_hold: "Paused", needs_action: "Action needed", paused: "Paused after failed payments" };

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// Your Nolgic account: sign in with a code we email you. Order history, and saved meters that follow you to any device.
export default function Account() {
  const [step, setStep] = useState<"loading" | "email" | "code" | "in" | "off">("loading");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [hp, setHp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [me, setMe] = useState<Me | null>(null);
  const months = recentMonths(Date.now(), 12);
  const [month, setMonth] = useState(months[0].key);
  const [dl, setDl] = useState<"" | "pdf" | "csv">("");
  const [dlError, setDlError] = useState("");
  const [planMsg, setPlanMsg] = useState("");
  // Wallet: undefined = not checked yet, null = no wallet yet, otherwise the account to fund.
  const [wallet, setWallet] = useState<{ account_number: string; bank_name: string | null; account_name?: string | null } | null | undefined>(undefined);
  const [activity, setActivity] = useState<{ kind: "credit" | "debit"; amountNgn: number; note: string; at: string }[]>([]);
  const [copied, setCopied] = useState(false);
  const [wf, setWf] = useState({ name: "", phone: "", id: "" });
  const [wBusy, setWBusy] = useState(false);
  // Wallet balance (naira) and card top-up.
  const [balance, setBalance] = useState<number | null>(null);
  const [topAmt, setTopAmt] = useState("");
  const [topBusy, setTopBusy] = useState(false);
  const [topMsg, setTopMsg] = useState("");
  const topOk = topAmt !== "" && Number(topAmt) >= 500 && Number(topAmt) <= 500000;
  const [wMsg, setWMsg] = useState("");
  // Wallet PIN: undefined = not checked yet. Asked for each wallet purchase.
  const [hasPin, setHasPin] = useState<boolean | undefined>(undefined);
  const [pinNew, setPinNew] = useState("");
  const [pinCurrent, setPinCurrent] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // PIN is offered to wallet holders, and to anyone holding a balance (a refund or extra from a bank transfer).
  const canPin = !!wallet || (balance ?? 0) > 0;
  useEffect(() => {
    if (!canPin) return;
    fetch("/api/account/wallet/pin", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setHasPin(d ? Boolean(d.has_pin) : undefined))
      .catch(() => setHasPin(undefined));
  }, [canPin]);

  async function savePin(e: React.FormEvent) {
    e.preventDefault();
    setPinMsg(null); setPinBusy(true);
    const body: { pin: string; currentPin?: string } = { pin: pinNew };
    if (hasPin) body.currentPin = pinCurrent;
    const r = await post("/api/account/wallet/pin", body).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setPinBusy(false);
    if (!r || !r.ok) { setPinMsg({ ok: false, text: d.error ?? "We couldn't save your PIN. Try again." }); return; }
    setHasPin(true); setPinNew(""); setPinCurrent("");
    setPinMsg({ ok: true, text: "Your wallet PIN is saved. You'll enter it to confirm each wallet payment." });
  }

  // Forgotten PIN: emailed code, then a new PIN.
  const [resetSent, setResetSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [resetPin, setResetPin] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState("");

  async function sendResetCode() {
    if (!me) return;
    setResetMsg(""); setResetBusy(true);
    const r = await post("/api/account/request", { email: me.email, website: "" }).catch(() => null);
    setResetBusy(false);
    if (!r || !r.ok) { setResetMsg("We couldn't send a code. Try again shortly."); return; }
    setResetSent(true); setResetMsg("We've emailed you a 6-digit code.");
  }

  async function resetPinWithCode(e: React.FormEvent) {
    e.preventDefault();
    setResetMsg(""); setResetBusy(true);
    const r = await post("/api/account/wallet/pin/reset", { code: resetCode, pin: resetPin }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setResetBusy(false);
    if (!r || !r.ok) { setResetMsg(d.error ?? "We couldn't reset your PIN. Try again."); return; }
    setHasPin(true); setResetSent(false); setResetCode(""); setResetPin("");
    setPinMsg({ ok: true, text: "Your PIN is reset. Use the new PIN for wallet payments." });
  }

  async function openWallet(e: React.FormEvent) {
    e.preventDefault();
    setWMsg(""); setWBusy(true);
    const body = { name: wf.name, phone: wf.phone, bvn: wf.id };
    const r = await post("/api/account/wallet", body).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setWBusy(false);
    if (!r || !r.ok) { setWMsg(d.error ?? "We couldn't open your wallet. Try again."); return; }
    setWallet(d.wallet);
    setWf({ name: "", phone: "", id: "" });
  }

  // Family wallet. Accepting an invite happens when a signed-in person opens the link from their email.
  const [famInvite, setFamInvite] = useState({ email: "", cap: "20000" });
  const [famAmt, setFamAmt] = useState<Record<string, string>>({});
  const [famMsg, setFamMsg] = useState("");
  const [famBusy, setFamBusy] = useState(false);

  async function famAct(body: Record<string, unknown>): Promise<boolean> {
    setFamMsg(""); setFamBusy(true);
    const r = await post("/api/account/family", body).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setFamBusy(false);
    if (!r || !r.ok) { setFamMsg(d.error ?? "That didn't work. Try again."); return false; }
    if (d.links) setMe((prev) => (prev ? { ...prev, family: d.links } : prev));
    setFamMsg(d.message ?? "Done.");
    return true;
  }

  useEffect(() => {
    if (!me) return;
    const token = new URLSearchParams(window.location.search).get("family_invite");
    if (!token) return;
    window.history.replaceState(null, "", window.location.pathname);
    famAct({ action: "accept", token }).then((ok) => { if (ok) setFamMsg("You've joined the family wallet. Money your sponsor sends goes into your wallet balance."); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.email]);

  async function planAct(planId: string, action: "pause" | "resume" | "cancel" | "approve_price") {
    setPlanMsg("");
    const r = await post("/api/account/plans", { planId, do: action }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) { setPlanMsg(d.error ?? "Could not change this plan. Try again."); return; }
    setMe((prev) => (prev ? { ...prev, plans: d.plans } : prev));
    setPlanMsg(action === "pause" ? "Paused. We won't charge it until you resume." : action === "resume" ? "Resumed. We've emailed you the next charge date." : action === "approve_price" ? "New price approved." : "Cancelled.");
  }

  // Signed in: copy this device's saved list up, then keep the server's list (now the full one) on this device too.
  const load = useCallback(async (syncLocal: boolean) => {
    const r = await fetch("/api/account/me", { cache: "no-store" });
    if (r.status === 401) { setStep("email"); return; }
    if (!r.ok) { setError("We couldn't load your account. Refresh to try again."); setStep("email"); return; }
    let d: Me = await r.json();
    if (syncLocal) {
      const local = readSaved();
      if (local.length) {
        const a = await post("/api/account/saved", { action: "add", items: local }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        if (a?.saved) d = { ...d, saved: a.saved };
      }
    }
    writeSaved(d.saved);
    try { localStorage.setItem(ACCT_EMAIL_KEY, d.email); } catch { /* ignore */ }
    setMe(d); setStep("in");
  }, []);

  // The wallet and activity load alongside the account check, not after it, so the card appears in one round trip.
  // A signed-out visitor gets a 401 here, which simply leaves the wallet empty.
  useEffect(() => {
    load(true).catch(() => setStep("email"));
    fetch("/api/account/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { setWallet(d?.wallet ?? null); setBalance(typeof d?.balance === "number" ? d.balance : null); })
      .catch(() => setWallet(null));
    fetch("/api/account/wallet/activity", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setActivity(Array.isArray(d?.activity) ? d.activity : []))
      .catch(() => setActivity([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function topUp(e: React.FormEvent) {
    e.preventDefault();
    setTopBusy(true); setTopMsg("");
    const r = await post("/api/account/wallet/topup", { amountNgn: Number(topAmt) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok || !d.url) { setTopBusy(false); setTopMsg(d.error ?? "Couldn't start the payment. Try again."); return; }
    window.location.href = d.url;
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault(); if (busy) return;
    setBusy(true); setError("");
    try {
      const r = await post("/api/account/request", { email, website: hp });
      const d = await r.json().catch(() => ({}));
      if (r.status === 503) { setStep("off"); return; }
      if (!r.ok) { setError(d.error ?? "Something went wrong. Please try again."); return; }
      track("account_code_sent"); setCode(""); setStep("code");
    } catch { setError("Can't reach Nolgic. Check your connection and try again."); } finally { setBusy(false); }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setError("");
    try {
      const r = await post("/api/account/verify", { email, code });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error ?? "That code isn't right."); return; }
      track("account_signin");
      // Return to the page the customer came from (only same-site paths, e.g. /?next).
      const next = new URLSearchParams(window.location.search).get("next") ?? "";
      if (next.startsWith("/") && !next.startsWith("//")) { window.location.href = next; return; }
      await load(true);
    } catch { setError("Can't reach Nolgic. Check your connection and try again."); } finally { setBusy(false); }
  }

  async function signOut() {
    await post("/api/account/logout", {}).catch(() => null);
    try { localStorage.removeItem(ACCT_EMAIL_KEY); } catch { /* ignore */ }
    setMe(null); setEmail(""); setCode(""); setStep("email");
  }

  async function removeOne(s: Saved) {
    if (!me) return;
    setMe({ ...me, saved: me.saved.filter((x) => x.id !== s.id) });
    writeSaved(readSaved().filter((x) => x.id !== s.id));
    await post("/api/account/saved", { action: "remove", id: s.id }).catch(() => null);
  }

  function payOne(s: Saved) {
    track("account_pay", s.tab);
    post("/api/account/saved", { action: "touch", id: s.id }).catch(() => null);
    window.location.href = `/?pay=${encodeURIComponent(s.id)}#pay`;
  }

  // Downloads go through the page so an ended session or a server error shows a message instead of saving an error file.
  async function download(format: "pdf" | "csv") {
    if (dl) return;
    setDl(format); setDlError(""); track("account_statement", format);
    try {
      const r = await fetch(`/api/account/statement?month=${encodeURIComponent(month)}&format=${format}`, { cache: "no-store" });
      if (r.status === 401) { setMe(null); setStep("email"); setError("Your session has ended. Sign in again to download."); return; }
      if (!r.ok) { const d = await r.json().catch(() => ({})); setDlError(d.error ?? "We couldn't build that statement. Try again."); return; }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a"); a.href = url; a.download = `nolgic-statement-${month}.${format}`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch { setDlError("Can't reach Nolgic. Check your connection and try again."); } finally { setDl(""); }
  }

  const btn = "h-12 px-6 rounded-xl bg-cta text-oncta font-display font-bold hover:brightness-105 active:brightness-95 disabled:opacity-50";

  return (
    <main id="content" className="max-w-xl mx-auto px-5 pt-12 pb-24">
      <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-tight tracking-tight">Your account</h1>

      {step === "loading" && <p className="mt-6 text-haze" role="status">Loading…</p>}

      {step === "off" && (
        <p className="mt-6 text-haze text-lg leading-relaxed" role="status">Accounts aren&rsquo;t open yet. You can still pay without one, and <Link href="/find-order" className="underline">find an order</Link> by email.</p>
      )}

      {step === "email" && (
        <form onSubmit={sendCode} className="mt-4">
          <p className="text-haze text-lg leading-relaxed">See your orders and keep your meters, smartcards and numbers on every device. No password. We email you a code.</p>
          <label htmlFor="acct-email" className="mt-6">Your email</label>
          <input id="acct-email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} name="website" />
          {error && <p className="text-bad text-sm mt-2" role="alert">{error}</p>}
          <button type="submit" disabled={busy || !email} className={`mt-4 ${btn}`}>{busy ? "Sending…" : "Email me a code"}</button>
          <p className="text-haze text-sm mt-4 leading-relaxed">Use the email you pay with, so your past orders show up. Paying never needs an account.</p>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={verify} className="mt-4">
          <p className="text-haze text-lg leading-relaxed">We sent a 6-digit code to <span className="text-paper font-medium break-all">{email}</span>. It can take a minute, and it may land in spam.</p>
          <label htmlFor="acct-code" className="mt-6">Code</label>
          <input id="acct-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" className="tracking-[0.4em] text-xl" />
          {error && <p className="text-bad text-sm mt-2" role="alert">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" disabled={busy || code.length !== 6} className={btn}>{busy ? "Checking…" : "Sign in"}</button>
            <button type="button" onClick={() => { setError(""); setStep("email"); }} className="h-12 px-5 rounded-xl border border-paper/25 font-semibold hover:bg-sunk">Use another email</button>
            <button type="button" onClick={() => sendCode()} disabled={busy} className="h-12 px-5 rounded-xl border border-paper/25 font-semibold hover:bg-sunk disabled:opacity-50">Send again</button>
          </div>
        </form>
      )}

      {step === "in" && me && (
        <>
          <div className="mt-6 flex items-center gap-3">
            <div aria-hidden="true" className="h-12 w-12 shrink-0 rounded-full bg-cta text-oncta grid place-items-center font-display font-extrabold text-xl">
              {(wallet?.account_name || me.email).trim().charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold text-lg truncate">{wallet?.account_name || me.email.split("@")[0]}</p>
              <p className="text-haze text-sm truncate">{me.email}</p>
            </div>
            <button type="button" onClick={signOut} className="text-sm text-haze underline underline-offset-4 hover:text-paper">Sign out</button>
          </div>

          {wallet === undefined && (
            <div aria-hidden="true" className="mt-6 h-56 animate-pulse rounded-[28px] bg-sunk ring-1 ring-line" />
          )}
          {balance !== null && wallet && (
            <section aria-labelledby="acct-balance" className="relative mt-6 overflow-hidden rounded-[28px] p-6 sm:p-7 text-white bg-[linear-gradient(135deg,#1d2a6b_0%,#121a45_55%,#0b1026_100%)] ring-1 ring-white/10 shadow-[0_24px_60px_-20px_rgba(29,42,107,0.8)]">
              <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-cta/25 blur-3xl" />
              <span aria-hidden="true" className="pointer-events-none absolute -left-10 -bottom-24 h-48 w-48 rounded-full bg-tungsten/30 blur-3xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">Nolgic wallet</p>
                  <p id="acct-balance" className="mt-2 font-display font-extrabold text-[2.6rem] leading-none sm:text-5xl num">{naira(balance)}</p>
                </div>
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cta text-oncta font-display font-extrabold">₦</span>
              </div>
              {balance < 1000 && (
                <p className="relative mt-4 rounded-xl bg-cta/15 px-3 py-2 text-sm text-cta">Low balance. <a href="#topup" className="font-semibold underline">Top up</a> to keep paying in one tap.</p>
              )}
              <div className="relative mt-6 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">Fund by bank transfer</p>
                  {wallet.bank_name && <p className="text-xs text-white/80">{wallet.bank_name}</p>}
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="font-display font-bold text-xl tracking-[0.12em] num">{wallet.account_number}</p>
                  <button type="button" onClick={() => { navigator.clipboard?.writeText(wallet.account_number); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                    className="h-9 shrink-0 rounded-full bg-cta px-4 text-sm font-semibold text-oncta hover:brightness-110">{copied ? "Copied" : "Copy"}</button>
                </div>
              </div>
              <div className="relative mt-6 grid grid-cols-3 gap-3">
                {!bankFundingOnly() ? (
                  <a href="#topup" className="flex flex-col items-center gap-2 rounded-2xl bg-white/[0.06] py-3 text-xs font-semibold hover:bg-white/10">
                    <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-cta text-oncta text-lg font-bold">+</span>Top up
                  </a>
                ) : (
                  <span className="flex flex-col items-center gap-2 rounded-2xl bg-white/[0.04] py-3 text-xs font-semibold text-white/60">
                    <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-lg">+</span>Bank only
                  </span>
                )}
                <Link href="/#pay" className="flex flex-col items-center gap-2 rounded-2xl bg-white/[0.06] py-3 text-xs font-semibold hover:bg-white/10">
                  <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-lg">₦</span>Pay a bill
                </Link>
                <a href="#acct-activity" className="flex flex-col items-center gap-2 rounded-2xl bg-white/[0.06] py-3 text-xs font-semibold hover:bg-white/10">
                  <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-lg">≡</span>Activity
                </a>
              </div>
            </section>
          )}

          {balance !== null && !wallet && (
            <section aria-labelledby="acct-balance" className="mt-6 rounded-3xl border border-line bg-panel p-6">
              <p className="text-sm text-haze">Nolgic wallet balance</p>
              <p id="acct-balance" className="font-display font-extrabold text-4xl mt-1 num">{naira(balance)}</p>
              <p className="text-haze text-sm mt-2">
                {balance > 0 ? "Set your wallet PIN below to spend this on any bill. To fund it yourself, open your wallet below." : "Open your wallet below to fund it by bank transfer or card."}
              </p>
            </section>
          )}

          {activity.length > 0 && (
            <section className="mt-8" aria-labelledby="acct-activity">
              <div className="flex items-end justify-between">
                <h2 id="acct-activity" className="font-display font-bold text-xl">Activity</h2>
                <p className="text-xs text-haze">Latest {activity.length}</p>
              </div>
              <ul className="mt-3 space-y-2">
                {activity.map((a, i) => {
                  const credit = a.kind === "credit";
                  return (
                    <li key={i} className="flex items-center gap-3 rounded-2xl bg-panel py-3 pl-4 pr-20 ring-1 ring-line sm:pr-4">
                      <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-display font-bold ${credit ? "bg-ok/15 text-ok" : "bg-paper/10 text-paper"}`}>
                        {credit ? "↓" : "↑"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{a.note || (credit ? "Money in" : "Bill paid")}</p>
                        <p className="text-haze text-xs">{day(a.at)}</p>
                      </div>
                      <p className={`shrink-0 font-display font-bold num ${credit ? "text-ok" : "text-paper"}`}>
                        {credit ? "+" : "−"}{naira(a.amountNgn)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {canPin && (
            <section className="mt-8" id="wallet-pin" aria-labelledby="acct-pin">
              <h2 id="acct-pin" className="font-display font-bold text-xl">Wallet PIN</h2>
              {hasPin === undefined && <p className="text-haze text-sm mt-1" role="status">Checking your PIN…</p>}
              {hasPin === false && (
                <p className="text-haze text-sm mt-1">Set a 4-digit PIN. You'll enter it to confirm each payment from your wallet.</p>
              )}
              {hasPin === true && (
                <p className="text-haze text-sm mt-1">Your PIN is set. To change it, enter your current PIN first.</p>
              )}

              {hasPin !== undefined && (
                <form onSubmit={savePin} className="mt-4 grid gap-3 max-w-xs">
                  {hasPin && (
                    <div>
                      <label htmlFor="pin-current" className="block text-sm text-haze">Current PIN</label>
                      <input
                        id="pin-current"
                        type="password"
                        inputMode="numeric"
                        autoComplete="current-password"
                        maxLength={4}
                        value={pinCurrent}
                        onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        className="num tracking-[0.3em]"
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="pin-new" className="block text-sm text-haze">{hasPin ? "New PIN" : "Choose a 4-digit PIN"}</label>
                    <input
                      id="pin-new"
                      type="password"
                      inputMode="numeric"
                      autoComplete="new-password"
                      maxLength={4}
                      value={pinNew}
                      onChange={(e) => setPinNew(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      aria-describedby="pin-hint"
                      className="num tracking-[0.3em]"
                    />
                    <p id="pin-hint" className="text-haze text-xs mt-1">Use 4 digits. Don't use your birthday or phone number.</p>
                  </div>
                  <button
                    type="submit"
                    disabled={pinBusy || pinNew.length !== 4 || (hasPin === true && pinCurrent.length !== 4)}
                    className={`${btn} w-full sm:w-auto`}
                  >
                    {pinBusy ? "Saving…" : hasPin ? "Change PIN" : "Save PIN"}
                  </button>
                </form>
              )}
              {hasPin === true && !resetSent && (
                <button type="button" onClick={sendResetCode} disabled={resetBusy} className="mt-3 text-tungsten text-sm font-semibold underline">
                  {resetBusy ? "Sending code…" : "Forgot your PIN? Email me a code"}
                </button>
              )}
              {hasPin === true && resetSent && (
                <form onSubmit={resetPinWithCode} className="mt-4 grid gap-3 max-w-xs">
                  <div>
                    <label htmlFor="pin-reset-code" className="block text-sm text-haze">6-digit code from your email</label>
                    <input id="pin-reset-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                      value={resetCode} onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))} className="num tracking-[0.3em]" />
                  </div>
                  <div>
                    <label htmlFor="pin-reset-new" className="block text-sm text-haze">New 4-digit PIN</label>
                    <input id="pin-reset-new" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4}
                      value={resetPin} onChange={(e) => setResetPin(e.target.value.replace(/\D/g, "").slice(0, 4))} className="num tracking-[0.3em]" />
                  </div>
                  <button type="submit" disabled={resetBusy || resetCode.length !== 6 || resetPin.length !== 4} className={`${btn} w-full sm:w-auto`}>
                    {resetBusy ? "Resetting…" : "Reset PIN"}
                  </button>
                  {resetMsg && <p className="text-sm text-bad" role="alert">{resetMsg}</p>}
                </form>
              )}
              {pinMsg && (
                <p className={`text-sm mt-2 ${pinMsg.ok ? "text-ok" : "text-bad"}`} role={pinMsg.ok ? "status" : "alert"}>{pinMsg.text}</p>
              )}
            </section>
          )}

          {balance !== null && wallet && (
            <section className="mt-8" id="topup" aria-labelledby="acct-topup">
              <h2 id="acct-topup" className="font-display font-bold text-xl">Top up your wallet</h2>
              <p className="text-haze text-sm mt-1">Pay by card or bank app. Your balance updates as soon as the payment is confirmed.</p>

              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Quick amounts">
                {[1000, 2000, 5000, 10000, 20000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={topAmt === String(v)}
                    onClick={() => setTopAmt(String(v))}
                    className={`h-10 px-4 rounded-xl border font-display font-semibold num ${topAmt === String(v) ? "bg-cta text-oncta border-cta" : "border-line bg-panel text-paper hover:brightness-110"}`}
                  >
                    {naira(v)}
                  </button>
                ))}
                {balance < 5000 && (
                  <button
                    type="button"
                    onClick={() => setTopAmt(String(Math.min(500000, 5000 - Math.floor(balance))))}
                    className="h-10 px-4 rounded-xl border border-tungsten/60 text-tungsten font-display font-semibold hover:bg-tungsten/10"
                  >
                    Top up to ₦5,000
                  </button>
                )}
              </div>

              {bankFundingOnly() ? (
                <div className="mt-4 rounded-xl border border-line bg-panel p-4 text-sm text-haze">
                  Fund your wallet by bank transfer to your Nolgic account number above{wallet.bank_name ? ` (${wallet.bank_name})` : ""}. Your balance updates once the transfer is confirmed.
                </div>
              ) : (
              <form onSubmit={topUp} className="mt-4">
                <label htmlFor="top-amt" className="block text-sm text-haze">Amount to add</label>
                <div className="mt-1 relative max-w-xs">
                  <span aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 font-display font-bold text-haze">₦</span>
                  <input
                    id="top-amt"
                    inputMode="numeric"
                    autoComplete="off"
                    value={topAmt ? Number(topAmt).toLocaleString("en-NG") : ""}
                    onChange={(e) => setTopAmt(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))}
                    placeholder="0"
                    aria-invalid={topAmt !== "" && !topOk}
                    aria-describedby="top-hint"
                    className="pl-9 num"
                  />
                </div>
                <p id="top-hint" className={`text-sm mt-2 ${topAmt !== "" && !topOk ? "text-bad" : "text-haze"}`}>
                  {topAmt === "" && "Enter between ₦500 and ₦500,000."}
                  {topAmt !== "" && Number(topAmt) < 500 && "The minimum top-up is ₦500."}
                  {topAmt !== "" && Number(topAmt) > 500000 && "The maximum top-up is ₦500,000."}
                  {topOk && `Your balance will be ${naira(balance + Number(topAmt))} once paid.`}
                </p>
                <button type="submit" disabled={topBusy || !topOk} className={`${btn} mt-4 w-full sm:w-auto`}>
                  {topBusy ? "Opening payment…" : topOk ? `Top up ${naira(Number(topAmt))} by card` : "Choose an amount"}
                </button>
              </form>
              )}
              {topMsg && <p className="text-bad text-sm mt-2" role="alert">{topMsg}</p>}
            </section>
          )}

          {wallet === null && (
          <section className="mt-9" aria-labelledby="acct-wallet">
            <h2 id="acct-wallet" className="font-display font-bold text-xl">Your Nolgic wallet</h2>
            {wallet === undefined && <p className="text-haze mt-2" role="status">Checking your wallet…</p>}
            {wallet === null && (
              <form onSubmit={openWallet} className="mt-3">
                <p className="text-haze leading-relaxed">Open a wallet to fund bills from a bank transfer. We need your name and BVN, as they appear on your bank account. Our payment partner verifies it. Nolgic doesn&rsquo;t store it.</p>
                <label htmlFor="w-name" className="mt-4">Full name, as on your BVN</label>
                <input id="w-name" required minLength={3} maxLength={100} value={wf.name} onChange={(e) => setWf({ ...wf, name: e.target.value })} autoComplete="name" />
                <label htmlFor="w-phone" className="mt-4">Phone number</label>
                <input id="w-phone" required inputMode="tel" value={wf.phone} onChange={(e) => setWf({ ...wf, phone: e.target.value })} placeholder="08012345678" autoComplete="tel" />
                <label htmlFor="w-id" className="mt-4">BVN (11 digits)</label>
                <input id="w-id" required inputMode="numeric" pattern="[0-9]{11}" maxLength={11} value={wf.id} onChange={(e) => setWf({ ...wf, id: e.target.value.replace(/\D/g, "") })} />
                {wMsg && <p className="text-bad text-sm mt-2" role="alert">{wMsg}</p>}
                <button type="submit" disabled={wBusy} className={`mt-5 ${btn}`}>{wBusy ? "Opening…" : "Open my wallet"}</button>
              </form>
            )}
          </section>
          )}

          <section className="mt-9" aria-labelledby="acct-saved">
            <h2 id="acct-saved" className="font-display font-bold text-xl">Saved meters, cards and numbers</h2>
            {me.saved.length === 0 ? (
              <p className="text-haze mt-2 leading-relaxed">Nothing saved yet. After a bill is delivered, tap <strong>Save</strong> on the receipt page and it will show up here on every device.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {me.saved.map((s) => (
                  <li key={s.id} className="py-3 flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-tight truncate">{s.nickname}</p>
                      <p className="text-sm text-haze leading-tight mt-0.5 truncate">{s.billerName ? s.billerName.replace(/\s*(PREPAID|POSTPAID)$/i, "") : s.label} {tail(s.identifier)}</p>
                    </div>
                    <button type="button" onClick={() => payOne(s)} className="h-11 px-5 rounded-xl bg-cta text-oncta font-display font-bold hover:brightness-105 active:brightness-95">Pay</button>
                    <button type="button" onClick={() => removeOne(s)} aria-label={`Remove ${s.nickname}`} className="w-10 h-11 flex items-center justify-center text-haze hover:text-bad">
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-haze text-xs mt-2 leading-relaxed">We keep only the number and provider. We check the account name again every time, before you pay.</p>
          </section>

          <section className="mt-10" aria-labelledby="acct-family">
            <h2 id="acct-family" className="font-display font-bold text-xl">Family wallet</h2>
            <p className="text-haze mt-2 leading-relaxed">Send money from your wallet to someone you support, so they can pay their own bills. Each person sets a monthly limit. Money stays inside Nolgic.</p>
            {(me.family ?? []).length > 0 && (
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-panel">
                {(me.family ?? []).map((l) => {
                  const other = l.role === "sponsor" ? l.dependantEmail : l.sponsorEmail;
                  const left = Math.max(0, l.monthlyCapNgn - l.sentThisMonthNgn);
                  return (
                    <li key={l.id} className="px-4 py-3">
                      <div className="flex justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{other}</p>
                          <p className="text-haze text-xs">{l.role === "sponsor" ? "Your family member" : "Sponsored by them"} · {FAMILY_STATUS[l.status] ?? l.status}</p>
                        </div>
                        {l.role === "sponsor" && l.status !== "invited" && (
                          <p className="text-right text-xs text-haze shrink-0">Limit {naira(l.monthlyCapNgn)}<br />{naira(left)} left this month</p>
                        )}
                      </div>
                      {l.role === "sponsor" && l.status === "active" && (
                        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); famAct({ action: "transfer", id: l.id, amount: Number(famAmt[l.id]) }).then((ok) => { if (ok) setFamAmt({ ...famAmt, [l.id]: "" }); }); }}>
                          <label htmlFor={`fam-amt-${l.id}`} className="sr-only">Amount to send in naira</label>
                          <input id={`fam-amt-${l.id}`} inputMode="numeric" placeholder="Amount ₦" value={famAmt[l.id] ?? ""} onChange={(e) => setFamAmt({ ...famAmt, [l.id]: e.target.value.replace(/\D/g, "") })} className="h-11 w-36 rounded-xl border border-line bg-panel px-3" />
                          <button type="submit" disabled={famBusy || !famAmt[l.id]} className="h-11 px-4 rounded-xl bg-cta text-oncta font-display font-bold disabled:opacity-50">Send</button>
                        </form>
                      )}
                      {l.role === "sponsor" && l.status !== "removed" && (
                        <div className="mt-3 flex flex-wrap gap-2 text-sm">
                          {l.status === "active" && <button type="button" disabled={famBusy} onClick={() => famAct({ action: "pause", id: l.id })} className="px-3 py-2 rounded-lg border border-paper/25 hover:bg-sunk">Pause</button>}
                          {l.status === "paused" && <button type="button" disabled={famBusy} onClick={() => famAct({ action: "resume", id: l.id })} className="px-3 py-2 rounded-lg border border-paper/25 hover:bg-sunk">Resume</button>}
                          <button type="button" disabled={famBusy} onClick={() => { if (window.confirm(`Remove ${other} from your family wallet? Money already sent stays in their wallet.`)) famAct({ action: "remove", id: l.id }); }} className="px-3 py-2 rounded-lg border border-paper/25 hover:bg-sunk">Remove</button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <form className="mt-4 rounded-2xl border border-line bg-panel p-4 space-y-3" onSubmit={(e) => { e.preventDefault(); famAct({ action: "invite", email: famInvite.email, cap: Number(famInvite.cap) }).then((ok) => { if (ok) setFamInvite({ email: "", cap: famInvite.cap }); }); }}>
              <p className="font-semibold">Add someone</p>
              <div className="flex flex-wrap gap-2">
                <div className="flex-1 min-w-[12rem]">
                  <label htmlFor="fam-email">Their email</label>
                  <input id="fam-email" type="email" value={famInvite.email} onChange={(e) => setFamInvite({ ...famInvite, email: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-panel px-3" />
                </div>
                <div className="w-40">
                  <label htmlFor="fam-cap">Monthly limit ₦</label>
                  <input id="fam-cap" inputMode="numeric" value={famInvite.cap} onChange={(e) => setFamInvite({ ...famInvite, cap: e.target.value.replace(/\D/g, "") })} className="h-11 w-full rounded-xl border border-line bg-panel px-3" />
                </div>
              </div>
              <button type="submit" disabled={famBusy || !famInvite.email || !famInvite.cap} className="h-11 px-5 rounded-xl bg-cta text-oncta font-display font-bold disabled:opacity-50">Send invite</button>
              <p className="text-haze text-xs leading-relaxed">They get an email with a link. They must accept it while signed in with that email. The limit is the most you can send them in a calendar month.</p>
            </form>
            {famMsg && <p className="text-sm mt-3" role="status">{famMsg}</p>}
          </section>

          <section className="mt-10" aria-labelledby="acct-spend">
            <h2 id="acct-spend" className="font-display font-bold text-xl">Spending</h2>
            {(() => {
              const s = summariseSpend(me.orders);
              const cmp = comparison(s.thisMonth.total, s.lastMonth.total);
              const monthName = (key: string) => new Date(`${key}-15T12:00:00+01:00`).toLocaleDateString("en-GB", { month: "long", timeZone: "Africa/Lagos" });
              const maxBill = s.byBill[0]?.total ?? 0;
              return (
                <>
                  <div className="mt-3 rounded-2xl border border-line bg-panel p-5">
                    <p className="text-haze text-sm">{monthName(s.thisMonth.key)} so far</p>
                    <p className="font-display font-bold text-3xl num mt-1">{naira(s.thisMonth.total)}</p>
                    <p className="text-haze text-sm mt-1">
                      {s.thisMonth.count === 0 ? "No bills delivered this month yet." : `${s.thisMonth.count} ${s.thisMonth.count === 1 ? "bill" : "bills"} delivered`}
                      {cmp ? ` · ${cmp}` : ""}
                    </p>
                    {(s.pendingCount > 0 || s.refundedCount > 0) && (
                      <p className="text-haze text-xs mt-2 leading-relaxed">
                        {s.pendingCount > 0 && `${s.pendingCount} still being delivered, not counted yet. `}
                        {s.refundedCount > 0 && `${s.refundedCount} refunded this month, not counted.`}
                      </p>
                    )}
                  </div>
                  {s.byBill.length > 0 && (
                    <ul className="mt-3 space-y-3">
                      {s.byBill.map((b) => (
                        <li key={b.name}>
                          <div className="flex justify-between gap-4 text-sm">
                            <span className="truncate">{b.name} <span className="text-haze">· {b.count}×</span></span>
                            <span className="num font-semibold shrink-0">{naira(b.total)}</span>
                          </div>
                          <div className="mt-1.5 h-2 rounded-full bg-sunk overflow-hidden" aria-hidden="true">
                            <div className="h-full rounded-full bg-cta" style={{ width: `${Math.round((b.total / maxBill) * 100)}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="text-haze text-xs mt-3 leading-relaxed">Only bills that were delivered count. Refunds are not spending.</p>
                </>
              );
            })()}
          </section>

          <section className="mt-10" aria-labelledby="acct-statement">
            <h2 id="acct-statement" className="font-display font-bold text-xl">Statements</h2>
            <p className="text-haze mt-2 leading-relaxed">Every bill you paid in a month, for your records or your accountant. Open the CSV in Excel or Google Sheets.</p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="stmt-month">Month</label>
                <select id="stmt-month" value={month} onChange={(e) => setMonth(e.target.value)}>
                  {months.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
              </div>
              <button type="button" onClick={() => download("pdf")} disabled={!!dl} className="h-12 px-5 rounded-xl bg-cta text-oncta font-display font-bold hover:brightness-105 active:brightness-95 disabled:opacity-50">{dl === "pdf" ? "Preparing…" : "Download PDF"}</button>
              <button type="button" onClick={() => download("csv")} disabled={!!dl} className="h-12 px-5 rounded-xl border border-paper/25 font-semibold hover:bg-sunk disabled:opacity-50">{dl === "csv" ? "Preparing…" : "Download CSV"}</button>
            </div>
            {dlError && <p className="text-bad text-sm mt-2" role="alert">{dlError}</p>}
            <p className="text-haze text-xs mt-2 leading-relaxed">Months are Nigerian time. Meter tokens and PINs are never included.</p>
          </section>

          <UpcomingBoard plans={me.plans ?? []} />

          <section className="mt-10" aria-labelledby="acct-plans">
            <h2 id="acct-plans" className="font-display font-bold text-xl">Monthly payments</h2>
            {(me.plans ?? []).length === 0 ? (
              <p className="text-haze mt-2 leading-relaxed">No monthly payments set up. Tick &ldquo;Repeat monthly&rdquo; when you pay a bill on the <Link href="/" className="underline">home page</Link>.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {(me.plans ?? []).map((p) => (
                  <li key={p.id} className="py-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <div className="font-semibold">{p.biller_name}</div>
                        <div className="text-haze text-sm">{p.identifier_label} {p.identifier}{p.card_last4 ? ` · card ending ${p.card_last4}` : ""}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold">₦{Math.round(p.amount_ngn).toLocaleString("en-NG")} a month</div>
                        <div className="text-haze text-sm">{PLAN_STATUS[p.status] ?? p.status}{p.status === "active" && p.next_run_on ? ` · next ${p.next_run_on}` : ""}</div>
                      </div>
                    </div>
                    {p.status === "needs_action" && p.pending_amount_ngn ? (
                      <p className="text-sm mt-2">The price changed to ₦{Math.round(p.pending_amount_ngn).toLocaleString("en-NG")}. Nothing is charged until you approve it.</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {p.status === "needs_action" && p.pending_amount_ngn ? <PlanBtn label={`Approve ₦${Math.round(p.pending_amount_ngn).toLocaleString("en-NG")}`} onClick={() => planAct(p.id, "approve_price")} /> : null}
                      {p.status === "active" ? <PlanBtn label="Pause" onClick={() => planAct(p.id, "pause")} /> : null}
                      {p.status === "on_hold" || p.status === "paused" ? <PlanBtn label="Resume" onClick={() => planAct(p.id, "resume")} /> : null}
                      <PlanBtn label="Cancel" danger onClick={() => { if (window.confirm(`Cancel the monthly payment for ${p.biller_name}?`)) planAct(p.id, "cancel"); }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {planMsg && <p role="status" className="text-sm mt-2">{planMsg}</p>}
          </section>

          <section className="mt-10" aria-labelledby="acct-orders">
            <h2 id="acct-orders" className="font-display font-bold text-xl">Your orders</h2>
            {me.orders.length === 0 ? (
              <p className="text-haze mt-2 leading-relaxed">No orders on this email in the last year. If you paid with another email, <Link href="/find-order" className="underline">find an order</Link> by that one.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {me.orders.map((o) => (
                  <li key={o.id}>
                    <Link href={`/order/${o.id}`} className="py-3 flex items-center gap-3 hover:bg-sunk -mx-2 px-2 rounded-lg">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-tight truncate">{o.name} <span className="num">{naira(o.amountNgn)}</span></p>
                        <p className="text-sm text-haze leading-tight mt-0.5 truncate">{day(o.at)}{o.tail ? ` · ${o.tail}` : ""} · {o.statusText}</p>
                      </div>
                      <span className="text-sm font-semibold">Receipt</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function PlanBtn({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`h-9 px-3 rounded-lg border text-sm font-semibold hover:bg-sunk ${danger ? "border-bad text-bad" : "border-paper/25"}`}>
      {label}
    </button>
  );
}
