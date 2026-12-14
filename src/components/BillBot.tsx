"use client";
import { useEffect, useState } from "react";
import { TABS, type TabBiller } from "@/lib/bill-tabs";
import { feeKindOf, ngnServiceFee } from "@/lib/ngn-fee";
import { paystackCardFee, cardSurchargeOn } from "@/lib/paystack-fee";
import { readRef } from "@/lib/referral-client";
import ExamFlow from "@/components/bot/ExamFlow";
import BulkFlow from "@/components/bot/BulkFlow";
import { readRep } from "@/lib/rep-client";
import { walletOnly } from "@/lib/wallet-only";
import { readAcctEmail } from "@/lib/account-client";

// Guided bill payment on the website. No free-text AI: every answer is a button or a short field.
// It calls the same endpoints as the pay page (/api/billers, /api/validate, /api/checkout), so the
// price, fee and checks are identical. Card or bank payment happens on the secure checkout page.

type Tab = (typeof TABS)[number];
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const niceName = (n: string) => n.replace(/\s+VTU$/i, "");
const QUICK = [1000, 2000, 5000, 10000, 20000];
const PAY_ON = process.env.NEXT_PUBLIC_NGN_PAY_ENABLED === "1";

type Item = TabBiller;
type Checked = { name: string | null; min: number; max: number };

export default function BillBot() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [checked, setChecked] = useState<Checked | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [amount, setAmount] = useState<number | null>(null);
  const [email, setEmail] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [special, setSpecial] = useState<"exam" | "bulk" | null>(null);
  const [planQuery, setPlanQuery] = useState("");
  const [planAll, setPlanAll] = useState(false);
  // First-order discount (percent off the service fee) from /api/config. 0 = none.
  const [newCustomerPct, setNewCustomerPct] = useState(0);
  // Whether this email gets the discount, checked against the server once the email is entered.
  const [newCustomerOk, setNewCustomerOk] = useState(false);
  // Signed-in customer: their account email and wallet balance (null = not signed in or unknown).
  const [accountEmail, setAccountEmail] = useState("");
  const [walletBal, setWalletBal] = useState<number | null>(null);
  const [showWalletPin, setShowWalletPin] = useState(false);
  const [walletPin, setWalletPin] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j?.newCustomerPct) setNewCustomerPct(Number(j.newCustomerPct)); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const ae = readAcctEmail();
    if (!ae) return;
    setAccountEmail(ae);
    let live = true;
    fetch("/api/account/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && typeof d.balance === "number") setWalletBal(d.balance); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    setNewCustomerOk(false);
    if (!email || newCustomerPct <= 0) return;
    let live = true;
    fetch(`/api/new-customer?email=${encodeURIComponent(email)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j?.eligible) setNewCustomerOk(true); })
      .catch(() => {});
    return () => { live = false; };
  }, [email, newCustomerPct]);

  useEffect(() => {
    fetch("/api/billers?country=NG")
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => {
        if (!ok || d.error || !(d.items ?? []).length) setLoadErr("We couldn’t load the list of services. Refresh the page to try again.");
        setItems(d.items ?? []);
      })
      .catch(() => { setItems([]); setLoadErr("We couldn’t load the list of services. Refresh the page to try again."); });
  }, []);

  function reset() {
    setTab(null); setProvider(null); setItem(null); setIdentifier(""); setChecked(null); setConfirmed(false);
    setAmount(null); setEmail(""); setTyped(""); setErr(null); setBusy(false); setSpecial(null);
    setPlanQuery(""); setPlanAll(false);
  }

  const tabItems = (items ?? []).filter((i) => (tab ? tab.match(i) : false));
  const providers = Array.from(new Set(tabItems.map((i) => i.biller_name))).sort((a, b) => niceName(a).localeCompare(niceName(b)));
  const planItems = tabItems.filter((i) => i.biller_name === provider);
  // Long lists (many data sizes) are shown in a compact grid: the first few, a search box, and "Show all".
  const PLAN_SHOWN = 8;
  const planMatches = planItems.filter((p) => p.name.toLowerCase().includes(planQuery.trim().toLowerCase()));
  const planVisible = planAll || planQuery.trim() ? planMatches : planMatches.slice(0, PLAN_SHOWN);
  // A TV renewal has no set price: once the number is checked, the amount due is the account balance (min = max).
  const dueBot = checked && checked.min > 0 && checked.min === checked.max ? checked.min : 0;
  const fixed = !!item && (item.amount > 0 || dueBot > 0);
  const finalAmount = fixed ? (item!.amount > 0 ? item!.amount : dueBot) : amount ?? 0;
  const feeBeforeDiscount = item && finalAmount > 0 ? ngnServiceFee(finalAmount, feeKindOf(item)) : 0;
  // First order from this email: the service fee is reduced by the discount percentage (same rule as /api/checkout).
  const discounted = newCustomerOk && newCustomerPct > 0;
  const fee = discounted ? Math.round(feeBeforeDiscount * (100 - newCustomerPct) / 100) : feeBeforeDiscount;
  const total = finalAmount + fee;
  // The bot always pays by card, so it shows the card total: the Paystack fee is added when the card surcharge is on.
  // This matches the server (/api/checkout adds the same fee), so the price shown is the price charged.
  const cardFee = cardSurchargeOn() && total > 0 ? paystackCardFee(total) : 0;
  const cardTotal = total + cardFee;
  // Wallet pays the total with no card fee. Only offered when the email typed is the signed-in account's email,
  // because the server refuses a wallet payment for any other email.
  const sameAccount = !!accountEmail && email.trim().toLowerCase() === accountEmail.trim().toLowerCase();
  const walletAvail = sameAccount && walletBal !== null && total > 0 && walletBal >= total;
  const walletShort = sameAccount && walletBal !== null && total > 0 && walletBal < total;

  // Which question is on screen now.
  const step: "tab" | "provider" | "plan" | "identifier" | "confirm" | "amount" | "email" | "summary" =
    !tab ? "tab"
    : !provider ? "provider"
    : !item ? "plan"
    : !checked ? "identifier"
    : !confirmed ? "confirm"
    : !fixed && amount == null ? "amount"
    : !email ? "email"
    : "summary";

  async function checkNumber() {
    setErr(null); setBusy(true);
    try {
      const r = await fetch("/api/validate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemCode: item!.item_code, billerCode: item!.biller_code, identifier: identifier.trim() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) { setErr(d.error ?? "We couldn’t check that number. Check it and try again."); return; }
      setChecked({ name: d.name ?? null, min: Number(d.minimum) || 0, max: Number(d.maximum) || 0 });
    } catch {
      setErr("Can’t reach Nolgic. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  async function pay(method: "card" | "wallet" = "card", pin = "") {
    setErr(null); setBusy(true);
    try {
      const r = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(), country: "NG", payIn: "ngn",
          ...(method === "wallet" ? { payMethod: "wallet", walletPin: pin } : {}),
          billerCode: item!.biller_code, itemCode: item!.item_code, billerName: item!.biller_name,
          identifier: identifier.trim(), identifierLabel: item!.label_name || "Account number",
          amountLocal: finalAmount, ref: readRef(), rep: readRep(),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.url) {
        if (method === "wallet") window.dispatchEvent(new Event("nolgic:wallet-changed"));
        window.location.href = d.url; return;
      }
      setErr(d.error ?? "Couldn’t start checkout. Try again.");
    } catch {
      setErr("Can’t reach Nolgic. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  function submitTyped(e: React.FormEvent) {
    e.preventDefault();
    const v = typed.trim();
    if (step === "identifier") { if (v) { setIdentifier(v); setTyped(""); } return; }
    if (step === "amount") {
      const n = Math.round(Number(v.replace(/[^\d]/g, "")));
      const min = checked?.min || 100, max = checked?.max || 500000;
      if (!Number.isFinite(n) || n < min || n > max) { setErr(`Enter an amount between ${naira(min)} and ${naira(max)}.`); return; }
      setErr(null); setAmount(n); setTyped(""); return;
    }
    if (step === "email") {
      if (!/^\S+@\S+\.\S+$/.test(v)) { setErr("Enter a valid email address for your receipt."); return; }
      setErr(null); setEmail(v); setTyped(""); return;
    }
  }

  // Undo the last answer and show that question again. Entries are kept so the person can change them.
  function goBack() {
    setErr(null); setBusy(false);
    switch (step) {
      case "provider": setTab(null); setTyped(""); break;
      case "plan": setProvider(null); setTyped(""); setPlanQuery(""); setPlanAll(false); break;
      case "identifier": setItem(null); setIdentifier(""); setTyped(""); break;
      case "confirm": setTyped(identifier); setChecked(null); setIdentifier(""); break;
      case "amount": setConfirmed(false); setTyped(""); break;
      case "email": setEmail(""); setTyped(""); if (fixed) setConfirmed(false); else setAmount(null); break;
      case "summary": setEmail(""); setTyped(""); break;
    }
  }

  // Once the number is entered, check it straight away (the same call the pay page makes).
  useEffect(() => {
    if (step === "identifier" && identifier && !busy && !checked) void checkNumber();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identifier]);

  const answer = (text: string) => <p className="ml-auto max-w-[85%] rounded-[20px] rounded-br-md bg-cta/90 text-oncta px-4 py-2.5 text-right font-medium shadow-sm">{text}</p>;
  const bot = (text: React.ReactNode) => <p className="max-w-[90%] rounded-[20px] rounded-bl-md bg-panel ring-1 ring-line px-4 py-2.5 shadow-sm">{text}</p>;
  // Three kinds of control, so people can tell them apart at a glance:
  //   choice    a tappable option in a question ("which one?"). Outlined card, full width.
  //   primary   the one action that moves on (Check, Set, Next, Pay). Solid amber.
  //   secondary the other answer to a yes/no question, or a safe alternative. Quiet outline.
  //   back      "Start again". Small text link, never mistaken for an option.
  const choice = "w-full min-h-12 rounded-xl border-2 border-haze/30 bg-panel px-4 py-3 text-left font-semibold text-paper hover:border-cta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta disabled:opacity-50";
  const compact = "min-h-12 rounded-xl border-2 border-haze/30 bg-panel px-3 py-2 text-left text-sm font-semibold text-paper hover:border-cta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta disabled:opacity-50";
  const primary = "min-h-12 rounded-xl bg-cta text-oncta px-4 py-3 font-display font-bold hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta disabled:opacity-50";
  const secondary = "min-h-12 rounded-xl border-2 border-haze/40 px-4 py-3 font-semibold text-paper hover:bg-haze/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta disabled:opacity-50";
  const back = "self-start py-2 text-sm text-haze underline hover:text-paper";
  const hint = "text-sm text-haze";
  const field = "min-h-12 flex-1 rounded-xl border-2 border-haze/40 bg-transparent px-4 py-2 text-paper focus-visible:outline-none focus-visible:border-cta";
  // Back steps one question up; Start again clears everything.
  const navRow = (
    <div className="flex flex-wrap gap-x-5">
      <button type="button" className={back} onClick={goBack}>Back</button>
      <button type="button" className={back} onClick={reset}>Start again</button>
    </div>
  );

  if (special) {
    return (
      <section aria-label="Bill payment bot" className="flex flex-col gap-3">
        {bot("Hi, I can pay your light, TV, airtime or data bill in a few taps. You see the name and the total before you pay.")}
        {special === "exam" ? <ExamFlow onStartAgain={reset} /> : <BulkFlow onStartAgain={reset} />}
      </section>
    );
  }

  if (items === null) return <p className="text-haze">Loading services…</p>;

  return (
    <section aria-label="Bill payment bot" className="flex flex-col gap-3">
      {bot("Hi, I can pay your light, TV, airtime or data bill in a few taps. You see the name and the total before you pay.")}

      {tab && answer(tab.label)}
      {provider && answer(niceName(provider))}
      {item && answer(fixed && finalAmount > 0 ? `${item.name} · ${naira(finalAmount)}` : item.name)}
      {checked && answer(identifier)}
      {checked && bot(checked.name ? <>Account name: <strong>{checked.name}</strong></> : "Number confirmed.")}
      {confirmed && answer("Yes, that’s right")}
      {!fixed && amount != null && answer(naira(amount))}
      {email && answer(email)}

      {loadErr && <p role="alert" className="text-bad">{loadErr}</p>}
      {err && <p role="alert" className="text-bad">{err}</p>}

      {step === "tab" && (
        <div className="flex flex-col gap-3">
          {bot("What do you want to pay for?")}
          <p className={hint}>Tap one</p>
          <div className="flex flex-col gap-2">
            {TABS.map((t) => (
              <button key={t.key} type="button" className={choice} onClick={() => setTab(t)}>{t.label}</button>
            ))}
            <button type="button" className={choice} onClick={() => setSpecial("exam")}>Exam PINs (JAMB, WAEC)</button>
            <button type="button" className={choice} onClick={() => setSpecial("bulk")}>Bulk airtime (many numbers)</button>
          </div>
        </div>
      )}

      {step === "provider" && (
        <div className="flex flex-col gap-3">
          {bot(`Which ${tab!.label.toLowerCase()} provider?`)}
          <p className={hint}>Tap one</p>
          {providers.length === 0 && <p className="text-haze">No providers are available right now.</p>}
          <div className="flex flex-col gap-2">
            {providers.map((p) => (
              <button key={p} type="button" className={choice} onClick={() => setProvider(p)}>{niceName(p)}</button>
            ))}
          </div>
          {navRow}
        </div>
      )}

      {step === "plan" && (
        <div className="flex flex-col gap-3">
          {bot(tab!.key === "electricity" ? "Which meter type?" : "Which one?")}
          <p className={hint}>Tap one</p>
          {planItems.length > PLAN_SHOWN && (
            <input type="search" value={planQuery} onChange={(e) => setPlanQuery(e.target.value)} aria-label="Search options"
              placeholder="Search, e.g. 5GB" className={field} />
          )}
          {planMatches.length === 0 && <p className="text-haze">Nothing matches that. Try another word.</p>}
          <div className="grid grid-cols-2 gap-2">
            {planVisible.map((p) => (
              <button key={p.item_code} type="button" className={compact} onClick={() => setItem(p)}>
                <span className="block">{p.name}</span>
                {p.amount > 0 && <span className="block text-sm font-normal text-haze">{naira(p.amount)}</span>}
              </button>
            ))}
          </div>
          {!planAll && !planQuery.trim() && planMatches.length > PLAN_SHOWN && (
            <button type="button" className={secondary} onClick={() => setPlanAll(true)}>Show all {planMatches.length}</button>
          )}
          {navRow}
        </div>
      )}

      {step === "identifier" && (
        <form onSubmit={submitTyped} className="flex flex-col gap-3">
          {bot(`Type your ${item!.label_name ? item!.label_name.toLowerCase() : "account number"}, then tap Check.`)}
          <div className="flex flex-col gap-2 pb-16 sm:flex-row sm:pb-0">
            <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={item!.label_name || "Account number"}
              className={field} />
            <button type="button" className={`${primary} w-full sm:w-auto`} disabled={busy || !typed.trim()} onClick={() => setIdentifier(typed.trim())}>
              {busy ? "Checking…" : "Check"}
            </button>
          </div>
          {navRow}
        </form>
      )}

      {step === "confirm" && (
        <div className="flex flex-col gap-3">
          {bot("Is this the right account?")}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={primary} onClick={() => { setConfirmed(true); setTyped(""); }}>Yes</button>
            <button type="button" className={secondary} onClick={() => { setChecked(null); setIdentifier(""); setTyped(""); }}>No, change it</button>
          </div>
          {navRow}
        </div>
      )}

      {step === "amount" && (
        <div className="flex flex-col gap-3">
          {bot(`How much do you want to pay? Between ${naira(checked?.min || 100)} and ${naira(checked?.max || 500000)}.`)}
          <p className={hint}>Tap an amount, or type your own below</p>
          <div className="grid grid-cols-2 gap-2">
            {QUICK.filter((a) => a >= (checked?.min || 100) && a <= (checked?.max || 500000)).map((a) => (
              <button key={a} type="button" className={choice} onClick={() => setAmount(a)}>{naira(a)}</button>
            ))}
          </div>
          <form onSubmit={submitTyped} className="flex gap-2">
            <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Amount in naira"
              className={field} placeholder="Other amount" />
            <button type="submit" className={primary}>Set</button>
          </form>
          {navRow}
        </div>
      )}

      {step === "email" && (
        <form onSubmit={submitTyped} className="flex flex-col gap-3">
          {bot("Type the email for your receipt, then tap Next.")}
          {accountEmail && <p className={hint}>Signed in? Use your account email to pay from your wallet.</p>}
          {newCustomerPct > 0 && <p className={hint}>New customer? Your first order gets {newCustomerPct}% off the service fee.</p>}
          <div className="flex gap-2">
            <input type="email" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Email address"
              className={field} placeholder="you@example.com" />
            <button type="submit" className={primary}>Next</button>
          </div>
          {navRow}
        </form>
      )}

      {step === "summary" && (
        <div className="flex flex-col gap-3">
          {bot(
            <>
              <span className="block">{item!.name}: {naira(finalAmount)}</span>
              {discounted && (
                <span className="block text-sm text-haze">First order: {newCustomerPct}% off the service fee (was {naira(feeBeforeDiscount)}).</span>
              )}
              {cardFee > 0 ? (
                <>
                  <span className="block text-sm text-haze">Service fee {naira(fee)}. Card processing fee {naira(cardFee)}. Card total <strong>{naira(cardTotal)}</strong>.</span>
                  {walletAvail && <span className="block text-sm text-haze">From your wallet it costs {naira(total)}, with no card fee.</span>}
                </>
              ) : (
                <span className="block text-sm text-haze">Service fee {naira(fee)}. Total <strong>{naira(total)}</strong>.</span>
              )}
            </>
          )}
          <p className="text-sm text-haze">{walletOnly() ? "Paid from your Nolgic wallet. If delivery fails, you’re refunded automatically." : "Pay from your wallet, or by card, bank transfer or USSD on the secure Paystack page. If delivery fails, you’re refunded automatically."}</p>
          {walletAvail && <p className="text-sm text-haze">Your wallet has {naira(walletBal!)}.</p>}
          {walletShort && <p className="text-sm text-haze">Your wallet has {naira(walletBal!)}, which isn’t enough for this bill. <a href="/account#topup" className="text-tungsten font-semibold underline">Top up</a> first.</p>}
          {!PAY_ON && <p className="text-haze">Payments open very shortly.</p>}
          {PAY_ON && walletAvail && !showWalletPin && (
            <button type="button" className={primary} disabled={busy} onClick={() => { setWalletPin(""); setShowWalletPin(true); }}>{`Pay ${naira(total)} from wallet`}</button>
          )}
          {PAY_ON && walletAvail && showWalletPin && (
            <div className="flex flex-col gap-2 rounded-xl ring-1 ring-line bg-panel p-3">
              <label htmlFor="bot-wallet-pin" className="text-sm font-semibold text-paper">Enter your 4-digit wallet PIN</label>
              <input id="bot-wallet-pin" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={walletPin}
                onChange={(e) => setWalletPin(e.target.value.replace(/\D/g, ""))} className={field} placeholder="••••" />
              <button type="button" className={primary} disabled={busy || walletPin.length !== 4} onClick={() => pay("wallet", walletPin)}>
                {busy ? "Paying from your wallet…" : `Confirm ${naira(total)} payment`}
              </button>
              <button type="button" className={back} disabled={busy} onClick={() => { setShowWalletPin(false); setWalletPin(""); }}>Cancel</button>
            </div>
          )}
          {PAY_ON && !walletOnly() && (
            <button type="button" className={walletAvail ? secondary : primary} disabled={busy} onClick={() => pay("card")}>{busy && !walletAvail ? "Opening checkout…" : `Pay ${naira(cardTotal)} by card or bank`}</button>
          )}
          {PAY_ON && walletOnly() && !walletAvail && (
            <p className="text-haze">Pay from your Nolgic wallet. Sign in and use the email on your account to pay.</p>
          )}
          {navRow}
        </div>
      )}
    </section>
  );
}
