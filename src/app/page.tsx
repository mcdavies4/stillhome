"use client";

import type { JSX } from "react";
import { walletOnly } from "@/lib/wallet-only";
import { paystackCardFee, cardSurchargeOn } from "@/lib/paystack-fee";

import Link from "next/link";
import { track } from "@/lib/track";
import Logo from "@/components/Logo";
import { useEffect, useMemo, useState } from "react";
import { allCountries, getCountry, type CountryCode } from "@/lib/countries";
import { ngnFeeRange, serviceFeeFrom, ngnMaxOrder, feeKindOf, type FeeKind, type FeeSettings } from "@/lib/ngn-fee";
import GetOnPlay from "@/components/GetOnPlay";
import GetOnTelegram from "@/components/GetOnTelegram";
import SavedList from "@/components/SavedList";
import WalletPrompt from "@/components/WalletPrompt";
import RefBanner from "@/components/RefBanner";
import { readRef } from "@/lib/referral-client";
import { readRep } from "@/lib/rep-client";
import { readSaved, rememberCandidate, type Saved } from "@/lib/saved";
import { readAcctEmail } from "@/lib/account-client";
import { GIFTS, OCCASIONS, NOTE_MAX, NAME_MAX, cleanText, clearGift, isGiftKey, rememberGift } from "@/lib/gift";
import BackSoon, { isBackSoon } from "@/components/BackSoon";
import { guessNetwork, localPhone, parseNetwork } from "@/lib/bulk-shared";
import FeatureShowcase, { NewStrip } from "@/components/FeatureShowcase";
import VerifyDemo from "@/components/VerifyDemo";
import QuickActions from "@/components/QuickActions";

type BillerItem = {
  biller_code: string;
  item_code: string;
  name: string;
  biller_name: string;
  short_name: string;
  amount: number;
  is_airtime: boolean;
  label_name: string;
};

// Naira (Nigeria-domestic) checkout stays hidden until a naira rail (Paystack or Flutterwave) is live:
// set NEXT_PUBLIC_NGN_PAY_ENABLED=1 in Vercel to show it.
const NGN_ENABLED = process.env.NEXT_PUBLIC_NGN_PAY_ENABLED === "1";
// Launch switches (all default OFF — set to "1" in Vercel to open each one):
//   NEXT_PUBLIC_UK_PAY_ENABLED  pay in £ by card (Stripe)
//   NEXT_PUBLIC_GH_ENABLED      Ghana
// While UK is off the site runs as a Nigeria-only, pay-in-naira product and
// shows UK / Ghana as "coming soon".
const UK_ENABLED = process.env.NEXT_PUBLIC_UK_PAY_ENABLED === "1";
const GH_ENABLED = process.env.NEXT_PUBLIC_GH_ENABLED === "1";
// How naira bills are paid, in words. Wallet-only mode pays from the Nolgic wallet; otherwise the card and bank options apply.
const NGN_HOW = walletOnly() ? "from your Nolgic wallet" : "by card, bank transfer or USSD";
const ANY_PAY = NGN_ENABLED || UK_ENABLED;
const DOMESTIC = !UK_ENABLED;
const FEE_RANGE = ngnFeeRange();
// WhatsApp receipts to the recipient stay hidden until a working WhatsApp sender is connected:
// set NEXT_PUBLIC_WHATSAPP_RECEIPTS=1 in Vercel to show the "Their mobile number" box.
const WA_RECEIPTS = process.env.NEXT_PUBLIC_WHATSAPP_RECEIPTS === "1";
const RECEIPT_TAIL = WA_RECEIPTS ? "the receipt goes to their phone — token included." : "your receipt, token included, arrives by email.";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;   // same shape the server checks
const itemKey = (i: BillerItem) => `${i.biller_code}:${i.item_code}:${i.short_name ?? i.name}`;

// Country-agnostic category matchers (work for NG discos AND GH's ECG etc.)
import { TABS } from "@/lib/bill-tabs";
import SeasonBanner from "@/components/SeasonBanner";
import ServicesStrip from "@/components/ServicesStrip";


const CHECKS = [
  { title: "See the name first", text: "We look up the meter, smartcard or number and show who it belongs to before you pay." },
  { title: "Refunded if it fails", text: "If delivery doesn\u2019t go through, your money goes back to you automatically." },
  { title: "No account needed", text: "Just an email address for your receipt. Use the website or the app." },
];

const CATEGORIES = [
  {
    title: "Electricity",
    text: "Prepaid meter tokens, issued once paid. The token is shown to you and emailed to you" + (WA_RECEIPTS ? " and sent to their phone." : "."),
    names: GH_ENABLED ? "IKEDC · EKEDC · AEDC · IBEDC · PHED · ECG (Ghana) and more" : "IKEDC · EKEDC · AEDC · IBEDC · PHED and more",
    icon: <path d="M13 2L5 13.5h6L10 22l9-12h-6.2L13 2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  },
  {
    title: "Cable TV",
    text: "Renew the decoder from your phone. Confirm the account holder's name, then pay.",
    names: "DStv · GOtv · StarTimes",
    icon: (<><rect x="3" y="5" width="18" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M8 21h8M12 17v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  },
  {
    title: "Airtime",
    text: "Credit lands on the phone instantly. Enter the number and the amount.",
    names: "MTN · Glo · Airtel · 9mobile",
    icon: (<><rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M11 18.5h2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  },
  {
    title: "Data",
    text: "Data bundles and home broadband for the people you keep connected.",
    names: GH_ENABLED ? "Mobile bundles · Surfline and Vodafone broadband (Ghana)" : "Mobile bundles and home broadband",
    icon: (<><path d="M3 9.5a14 14 0 0118 0M6 13a9.5 9.5 0 0112 0M9.3 16.4a5 5 0 015.4 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="12" cy="19.5" r="1.4" fill="currentColor" /></>),
  },
];

// What each of the four main buttons says under its name.
// Icon for each main tab, looked up by key so adding a tab cannot shift the others.
const TAB_ICON: Record<string, JSX.Element> = {
  electricity: CATEGORIES[0].icon,
  cable: CATEGORIES[1].icon,
  airtime: CATEGORIES[2].icon,
  internet: (<><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" fill="none" stroke="currentColor" strokeWidth="2" /></>),
  data: CATEGORIES[3].icon,
};

const TAB_HINT: Record<string, { title: string; hint: string }> = {
  electricity: { title: "Light", hint: "Tokens" },
  cable: { title: "TV", hint: "DStv, GOtv" },
  airtime: { title: "Airtime", hint: "All networks" },
  internet: { title: "Internet", hint: "Spectranet, Smile" },
  data: { title: "Data", hint: "Bundles" },
};

// The other things Nolgic does. Each one only appears when its own switch is on in Vercel,
// so a feature that isn't open yet never shows a button.
const EXTRAS = [
  {
    href: "/gift", title: "Send a gift", text: "Pay someone's light, airtime, data or TV before they ask, with your own message.",
    icon: (<><rect x="3.5" y="8.5" width="17" height="4" rx="1" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5C10 8.5 8 7.5 8 6a2 2 0 013-1.7c.7.5 1 1.7 1 4.2zM12 8.5c2 0 4-1 4-2.5a2 2 0 00-3-1.7c-.7.5-1 1.7-1 4.2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></>),
  },
  {
    href: "/sms", title: "Bulk SMS", text: "Send reminders, announcements and updates to many contacts at once.",
    icon: (<><path d="M4 5h16a2 2 0 012 2v9a2 2 0 01-2 2h-5l-3 3-3-3H4a2 2 0 01-2-2V7a2 2 0 012-2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M7 10h10M7 13h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  },
  process.env.NEXT_PUBLIC_BULK_ENABLED === "1" && {
    href: "/bulk", title: "Bulk airtime", text: "Top up many phone numbers in one go.",
    icon: (<><rect x="3" y="7" width="9" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><rect x="12" y="3" width="9" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /></>),
  },
  process.env.NEXT_PUBLIC_EXAMS_ENABLED === "1" && {
    href: "/exams", title: "Exam PINs", text: "JAMB and WAEC PINs, delivered once paid.",
    icon: (<><path d="M6 3h8.5L19 7.5V21H6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M9.5 12.5h6M9.5 16.5h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  },
  process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1" && {
    href: "/ask", title: "Ask someone to pay", text: "Send a link. A friend or family member pays it in naira.",
    icon: (<><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  },
  process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1" && {
    href: "/giveaway", title: "Run a giveaway", text: "Pay once for many people: light, airtime, data or TV, each delivered separately.",
    icon: (<><circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17" cy="9.5" r="2.4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M15.5 14.3c3 0 5 1.6 5 4.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  },
].filter(Boolean) as { href: string; title: string; text: string; icon: JSX.Element }[];

const FAQS_DIASPORA = [
  { q: "Which countries does Nolgic support?", a: "Nigeria and Ghana today — electricity, TV subscriptions, airtime and data in both. We're building Nolgic as one tool for paying bills across Africa, and more countries are on the way. Pick the country at the top of the payment form." },
  { q: "How do I pay a NEPA / electricity bill in Nigeria from the UK?", a: "Pick the DisCo (EKEDC, IKEDC, EEDC and others), enter the meter number, and we show you the registered account name. Pay in pounds by card and the prepaid token is issued once paid — we show it on screen, email it to you" + (WA_RECEIPTS ? ", and can send it to your family's phone." : ".") },
  { q: "Can I pay for DSTV or GOTV from abroad?", a: "Yes. Choose the package, enter the smartcard/IUC number, confirm the account holder's name we look up, and pay by card. The decoder is credited once paid — no one in Nigeria needs to queue or do anything." },
  { q: "How do I buy MTN, Airtel or Glo airtime from the UK?", a: "Select the network, enter the phone number and amount, and pay in pounds. The airtime lands on the phone instantly. Data bundles work the same way." },
  ...(NGN_ENABLED ? [
    { q: "Can I pay from inside Nigeria, in naira?", a: "Yes. Choose \"Nigeria — pay in ₦\" at the top of the payment form and pay " + NGN_HOW + ". The token or top-up is delivered once paid, with the same name-check and automatic refund if delivery fails." },
  ] : []),
  { q: "Is Nolgic a money transfer service?", a: "No — you're buying a prepaid product (a token, subscription or top-up) at a price shown upfront. We deliver the product directly; we never move money to a person." },
  { q: "What happens if delivery fails?", a: "You're refunded automatically and in full. You can never pay for something that wasn't delivered." },
  { q: "What does it cost?", a: "The price shown at checkout is everything — the product price plus a small service fee. No hidden exchange-rate surprises after the fact." },
];

const FAQS_DOMESTIC = [
  { q: "Where does Nolgic work?", a: "Nigeria. Pay in naira for electricity, TV, airtime and data on any Nigerian meter, decoder or phone number." },
  { q: "How do I buy electricity (NEPA) with Nolgic?", a: "Pick your DisCo (EKEDC, IKEDC, EEDC and others), enter the meter number, and we show you the registered account name. Pay " + NGN_HOW + " and the prepaid token is issued once paid — we show it on screen, email it to you" + (WA_RECEIPTS ? ", and can send it to another phone." : ".") },
  { q: "Can I pay for DSTV or GOTV?", a: "Yes. Choose the package, enter the smartcard/IUC number, confirm the account holder's name we look up, and pay. The decoder is credited once paid." },
  { q: "How do I buy MTN, Airtel or Glo airtime and data?", a: "Select the network, enter the phone number and the amount, and pay. The airtime or data lands on the phone instantly." },
  { q: "Is Nolgic a money transfer service?", a: "No — you're buying a prepaid product (a token, subscription or top-up) at a price shown upfront. We deliver the product directly; we never move money to a person." },
  { q: "What happens if delivery fails?", a: "You're refunded automatically and in full. You can never pay for something that wasn't delivered." },
  { q: "What does it cost?", a: `The price shown at checkout is everything — the amount you're buying plus a small service fee, shown before you pay. It is a small percentage of the amount: from ₦${FEE_RANGE.from.toLocaleString()} on airtime up to ₦${FEE_RANGE.to.toLocaleString()} on a large electricity token.` },
];

const PFM_ON = process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1";
const REPEAT_ON = process.env.NEXT_PUBLIC_RECURRING_ENABLED === "1";
const REPEAT_TERMS = "Repeat this bill every month. Each month Nolgic charges the same card for the same bill and amount, plus the service fee shown before you pay. You get an email before each charge and a receipt after delivery. Cancel any time from the link in any of these emails. If your bank asks you to approve a monthly charge, we email you the link and wait for your approval.";
const EXAMS_ON = process.env.NEXT_PUBLIC_EXAMS_ENABLED === "1";
const BILLS_ON = PFM_ON && process.env.NEXT_PUBLIC_BILLSLINK_ENABLED === "1";
// Questions about the features beyond one bill, so people who search for them find them.
const FAQS_MORE = [
  ...(PFM_ON ? [
    { q: "Can a friend or relative pay my bills for me?", a: "Yes. Use \"Ask someone to pay\": list what you need (light, TV, airtime, data" + (EXAMS_ON ? ", exam PINs" : "") + "), and send the one link it gives you on WhatsApp. They see exactly what it's for, with the name on each meter, and pay in naira " + NGN_HOW + ". Your tokens and top-ups arrive once paid." },
    ...(BILLS_ON ? [{ q: "What is a bills link?", a: "One permanent link for your light, TV, airtime and data. You add your meter, smartcard or number once and share the link with family and friends. Whenever they want to help, they open it, choose what to pay and how much, and pay in naira. It is delivered to you once paid. They see only your name and the last four digits, never the full number, and you can pause or delete the link at any time." }] : []),
    { q: "How do I run a giveaway for many people?", a: "If you have everyone's numbers, add them on the giveaway page and pay once. If you don't, make a giveaway link: share it, each person picks their own light, airtime, data or TV and enters their own number, then you check the list, remove anyone you don't know, and pay once. Each person is delivered separately and sees their own token. You choose how long the link stays open: 7, 14 or 30 days. Nothing is charged until you close the list and pay." },
  ] : []),
  ...(EXAMS_ON ? [
    { q: "Can I buy JAMB or WAEC PINs?", a: "Yes. Pick the PIN, enter the candidate's JAMB profile code or phone number, and the PIN arrives once paid." + (PFM_ON ? " A parent or sponsor can also pay for it with \"Ask someone to pay\", and a school or sponsor can cover many students with one giveaway link." : "") },
  ] : []),
];

const FAQS = [...(DOMESTIC ? FAQS_DOMESTIC : FAQS_DIASPORA).slice(0, 4), ...FAQS_MORE, ...(DOMESTIC ? FAQS_DOMESTIC : FAQS_DIASPORA).slice(4)];

const BRANDS = "MTN, Airtel, Glo, 9mobile, DStv, GOtv, StarTimes and every major electricity company";

const h2 = "font-display font-bold text-3xl md:text-[2.6rem] leading-[1.08] tracking-tight";

// Provider names from the catalogue read better without the "VTU" suffix.
const niceName = (n: string) => n.replace(/\s+VTU$/i, "");

// Where to find the number, shown under the field so people don't have to guess.
const IDENT_HINT: Record<string, string> = {
  electricity: "Your meter number is printed on the meter, or on an earlier token receipt.",
  cable: "Your smartcard or IUC number is on the back of the decoder card or on the decoder.",
};

const LABELS: Record<string, { provider: string; plan: string }> = {
  electricity: { provider: "Electricity company", plan: "Meter type" },
  cable: { provider: "TV provider", plan: "Package" },
  airtime: { provider: "Network", plan: "Amount" },
  internet: { provider: "Internet provider", plan: "Plan" },
  data: { provider: "Network or provider", plan: "Data plan" },
};

const QUICK_AMOUNTS = [200, 500, 1000, 2000, 5000];

// Keep only what the field can hold: a phone number keeps digits and a leading +; a meter or smartcard number drops spaces and dashes.
const cleanIdentifier = (v: string, isPhone: boolean) =>
  isPhone ? v.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "") : v.replace(/[\s\-]/g, "");

// 0803 123 4567 -> +2348031234567 (Nigeria) / 024 123 4567 -> +233241234567 (Ghana). Anything else is left as typed.
function withCountryCode(v: string, country: string): string {
  const n = v.replace(/[\s\-().]/g, "");
  if (!n || n.startsWith("+")) return n;
  if (n.startsWith("00")) return `+${n.slice(2)}`;
  const dial = country === "GH" ? "233" : "234";
  const len = country === "GH" ? 9 : 10;
  if (n.startsWith("0") && n.length === len + 1) return `+${dial}${n.slice(1)}`;
  if (n.startsWith(dial) && n.length === dial.length + len) return `+${n}`;
  return n;
}

export default function Home() {
  const [country, setCountry] = useState<CountryCode>("NG");
  const [payIn, setPayIn] = useState<"gbp" | "ngn">(UK_ENABLED ? "gbp" : "ngn");
  const [items, setItems] = useState<BillerItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("electricity");
  const [provider, setProvider] = useState("");
  const [item, setItem] = useState<BillerItem | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [amountLocal, setAmountLocal] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  // Gifting: arrives from /gift (?gift=electricity …). The message is written after the pay step is chosen and kept only in this browser.
  const [giftMode, setGiftMode] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftNote, setGiftNote] = useState("");
  const [giftFrom, setGiftFrom] = useState("");
  const [repeatMonthly, setRepeatMonthly] = useState(false);
  const [repeatConsent, setRepeatConsent] = useState(false);
  // From a reminder email (?rt=<private token>): the last order, fetched once, applied when the service list has loaded.
  const [remPrefill, setRemPrefill] = useState<{ tab: string; billerCode: string; itemCode: string; billerName: string; identifier: string; amount: number; email: string } | null>(null);
  // min/max come from the check. For a TV renewal they are equal: the outstanding balance is the amount due.
  const [validated, setValidated] = useState<{ name: string | null; min?: number; max?: number } | null>(null);
  const [busy, setBusy] = useState<"validate" | "pay" | null>(null);
  // Nolgic wallet balance for a signed-in customer (null = not signed in, or no wallet balance to show).
  const [walletBal, setWalletBal] = useState<number | null>(null);
  // Naira service-fee settings from the admin rules (via /api/config), so the fee shown is the fee charged.
  const [feeSettings, setFeeSettings] = useState<Partial<Record<FeeKind, FeeSettings>> | undefined>(undefined);
  // First-order discount for new customers (percent off the service fee), from /api/config. 0 = none.
  const [newCustomerPct, setNewCustomerPct] = useState(0);
  // Whether this email gets the first-order discount (checked against the server once the email is typed).
  const [newCustomerOk, setNewCustomerOk] = useState(false);
  useEffect(() => {
    setNewCustomerOk(false);
    if (!email || !email.includes("@") || newCustomerPct <= 0) return;
    let live = true;
    const t = setTimeout(() => {
      fetch(`/api/new-customer?email=${encodeURIComponent(email)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (live && j?.eligible) setNewCustomerOk(true); })
        .catch(() => {});
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [email, newCustomerPct]);
  useEffect(() => {
    let live = true;
    fetch("/api/config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j?.fees) setFeeSettings(j.fees); if (live && j?.newCustomerPct) setNewCustomerPct(Number(j.newCustomerPct)); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  const [showPin, setShowPin] = useState(false);
  const [pinInput, setPinInput] = useState("");
  useEffect(() => {
    if (!readAcctEmail()) return;
    fetch("/api/account/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && typeof d.balance === "number") setWalletBal(d.balance); })
      .catch(() => {});
  }, []);
  const [error, setError] = useState<string | null>(null);

  const cfg = getCountry(country);
  const inNgn = NGN_ENABLED && payIn === "ngn" && country === "NG";
  const fmtLocal = (n: number) => `${cfg.currencySymbol}${Number(n).toLocaleString()}`;

  // Reload billers whenever the country changes; reset the in-progress order.
  useEffect(() => {
    setItems([]); setLoaded(false); setItem(null); setProvider(""); setValidated(null); setIdentifier(""); setAmountLocal("");
    // While payments are closed the form is hidden, so don't ask the bills provider for a list nobody can use.
    if (!ANY_PAY) { setLoaded(true); return; }
    fetch(`/api/billers?country=${country}`)
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => {
        setItems(d.items ?? []); setLoaded(true);
        if (!ok || d.error || !(d.items ?? []).length) {
          setError(`We couldn’t load the list of services${d.error ? ` (${String(d.error).slice(0, 140)})` : ""}. Refresh the page to try again.`);
        }
      })
      .catch(() => { setLoaded(true); setError("We couldn’t load the list of services. Refresh the page to try again."); });
  }, [country]);

  useEffect(() => {
    const g = new URLSearchParams(window.location.search).get("gift");
    if (!isGiftKey(g)) return;
    setGiftMode(true); setGiftOpen(true); setTab(g);
    track("gift_start", g);
  }, []);

  useEffect(() => {
    const rt = new URLSearchParams(window.location.search).get("rt");
    if (!rt || !UUID_RE.test(rt)) return;
    let live = true;
    fetch(`/api/reminders/prefill?t=${encodeURIComponent(rt)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && d.identifier) { setRemPrefill(d); track("reminder_open", d.tab); } })
      .catch(() => { /* the plain form still works */ });
    return () => { live = false; };
  }, []);

  // Once the service list is in, fill the form from the reminder and check the name again, exactly like tapping a saved item.
  useEffect(() => {
    if (!remPrefill || !loaded || !items.length) return;
    const found = items.find((i) => i.biller_code === remPrefill.billerCode && i.item_code === remPrefill.itemCode) ?? null;
    const d = remPrefill; setRemPrefill(null);
    setError(null); setTab(TABS.some((t) => t.key === d.tab) ? d.tab : "electricity");
    setProvider(found?.biller_name ?? d.billerName); setItem(found); setIdentifier(d.identifier); setValidated(null);
    if (d.email) setEmail(d.email);
    if (!found) { setError("We couldn't find that service on the list right now. Choose it again below."); return; }
    if (!(found.amount > 0) && d.amount > 0) setAmountLocal(String(d.amount));
    validate(found, d.identifier);
  }, [remPrefill, loaded, items]);   // eslint-disable-line react-hooks/exhaustive-deps

  // "Pay" on the account page opens /?pay=<saved id>: fill the form from that saved item and check the name again, like tapping "Pay again".
  const [payId, setPayId] = useState<string | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("pay");
    if (p && /^[A-Za-z0-9-]{1,40}$/.test(p)) setPayId(p);
  }, []);
  useEffect(() => {
    if (!payId || !loaded || !items.length) return;
    const sv = readSaved().find((s) => s.id === payId); setPayId(null);
    const e = readAcctEmail(); if (e) setEmail((cur) => cur || e);
    if (sv) applySaved(sv);
  }, [payId, loaded, items]);   // eslint-disable-line react-hooks/exhaustive-deps

  const tabItems = useMemo(() => {
    const t = TABS.find((t) => t.key === tab)!;
    return items.filter(t.match);
  }, [items, tab]);

  // Group the tab's items by provider (e.g. one DisCo, one network) so long plan lists stay short.
  const providers = useMemo(() => {
    const m = new Map<string, BillerItem[]>();
    for (const i of tabItems) {
      const a = m.get(i.biller_name);
      if (a) a.push(i); else m.set(i.biller_name, [i]);
    }
    return Array.from(m.entries()).sort((a, b) => niceName(a[0]).localeCompare(niceName(b[0])));
  }, [tabItems]);

  // Hint only, never a switch: numbers can be ported, so the customer always chooses the network.
  const guessedName = useMemo(() => {
    if (tab !== "airtime" && tab !== "data") return null;
    const local = localPhone(identifier);
    const net = local ? guessNetwork(local) : null;
    if (!net) return null;
    const hit = providers.find(([n]) => parseNetwork(n.replace(/\b(airtime|vtu|data)\b/gi, "")) === net);
    return hit ? hit[0] : null;
  }, [tab, identifier, providers]);

  const plans = useMemo(() => {
    const group = providers.find(([n]) => n === provider)?.[1] ?? [];
    return group.every((i) => i.amount > 0) ? [...group].sort((a, b) => a.amount - b.amount) : group;
  }, [providers, provider]);

  // A TV renewal has no set price: once the number is checked, the amount due is the account balance (min = max).
  const dueNgn = validated && validated.min && validated.min > 0 && validated.min === validated.max ? validated.min : 0;
  const fixedAmount = !!item && (item.amount > 0 || dueNgn > 0);
  // FLW returns some countries' fixed prices in minor units (GH: pesewas).
  const fixedLocal = item && item.amount > 0 ? item.amount / cfg.fixedAmountDivisor : dueNgn;
  const billAmount = fixedAmount ? fixedLocal : Number(amountLocal || 0);
  const feeBeforeDiscount = billAmount > 0 ? serviceFeeFrom(billAmount, feeKindOf(item), feeSettings) : 0;
  // First-order discount for this email (server says yes), shown here so the checkout total matches what is charged.
  const ngnFee = newCustomerOk && newCustomerPct > 0 ? Math.round(feeBeforeDiscount * (100 - newCustomerPct) / 100) : feeBeforeDiscount;
  const ngnTotal = billAmount + ngnFee;
  // Wallet pays ngnTotal. Card, bank transfer and USSD go through Paystack and add its fee when the surcharge is on (same rule as /api/checkout).
  const cardFee = inNgn && billAmount > 0 && !walletOnly() && cardSurchargeOn() ? paystackCardFee(ngnTotal) : 0;
  const cardTotal = ngnTotal + cardFee;
  const isNoValidate = (i: BillerItem | null) =>
    !!i && (i.is_airtime || /VTU|AIRTIME|DATA|BROADBAND|SURFLINE|POSTPAID PAYMENT/i.test(i.biller_name + " " + i.name));

  // Naira checkout limits (the server enforces the same ones) — say so before the last step.
  const minNgn = cfg.minDomestic ?? cfg.minLocal;
  const belowMin = inNgn && billAmount > 0 && billAmount < minNgn;
  const ngnMax = ngnMaxOrder(cfg.maxLocal);
  const aboveMax = inNgn && billAmount > ngnMax;

  const stage = !item ? 0 : !validated ? 1 : 2;

  function chooseTab(key: string) {
    track("tab", key);
    setTab(key); setProvider(""); setItem(null); setValidated(null); setError(null);
  }
  function chooseProvider(name: string) {
    setProvider(name); setValidated(null); setError(null);
    const group = providers.find(([n]) => n === name)?.[1] ?? [];
    setItem(group.length === 1 ? group[0] : null);
  }
  function choosePlan(key: string) {
    const found = plans.find((i) => itemKey(i) === key) ?? null;
    setItem(found); setValidated(null); setError(null);
  }
  function jumpTo(key: string) {
    chooseTab(key);
    document.getElementById("pay")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Arguments let a tap on a saved item check it straight away, before React has applied the state it just set.
  async function validate(it: BillerItem | null = item, id: string = identifier) {
    if (!it || !id) return;
    if (isNoValidate(it)) { setValidated({ name: null }); setError(null); track("lookup_ok", tab); return; }
    setBusy("validate"); setError(null); setValidated(null);
    try {
      const r = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemCode: it.item_code, billerCode: it.biller_code, identifier: id }),
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error);
      setValidated({ name: d.name, min: Number(d.minimum) || 0, max: Number(d.maximum) || 0 });
      track("lookup_ok", tab);
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  }

  // Tap on a saved item: select its category, provider and plan, fill the number, and check the name again.
  function applySaved(sv: Saved) {
    const found = items.find((i) => itemKey(i) === sv.itemKey) ?? items.find((i) => i.biller_code === sv.billerCode && i.item_code === sv.itemCode) ?? null;
    setError(null);
    setTab(TABS.some((t) => t.key === sv.tab) ? sv.tab : "electricity");
    setProvider(found?.biller_name ?? sv.billerName);
    setItem(found);
    setIdentifier(sv.identifier);
    setValidated(null);
    if (!found) { setError("That one isn't on the list right now. Choose it again below."); return; }
    validate(found, sv.identifier);
    document.getElementById("pay")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function pay(method: "card" | "transfer" | "wallet" = "card", walletPin?: string) {
    if (!item || !validated) return;
    track("checkout_click", tab);
    setBusy("pay"); setError(null);
    try {
      const r = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country,
          payIn: inNgn ? "ngn" : "gbp",
          ...(method === "transfer" ? { payMethod: "transfer" } : {}),
          ...(method === "wallet" ? { payMethod: "wallet", walletPin: walletPin ?? "" } : {}),
          ...(REPEAT_ON && repeatMonthly && method === "card" ? { repeatMonthly: true, repeatConsent } : {}),
          email,
          billerCode: item.biller_code,
          itemCode: item.item_code,
          billerName: item.biller_name,
          identifier,
          identifierLabel: item.label_name || "Account number",
          amountLocal: fixedAmount ? fixedLocal : Number(amountLocal),
          recipientWhatsapp: whatsapp || null,
          ref: readRef(),
          rep: readRep(),
        }),
      });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      // Leave a short-lived note so the delivered page can offer to save this meter / smartcard / number.
      // A gift keeps its message in this browser so the delivered page can turn it into a WhatsApp message.
      const gn = cleanText(giftNote, NOTE_MAX), gf = cleanText(giftFrom, NAME_MAX);
      if (giftMode || gn || gf) { rememberGift({ identifier, from: gf, note: gn }); if (gn) track("gift_note", tab); } else clearGift();
      rememberCandidate({ tab, billerCode: item.biller_code, billerName: item.biller_name, itemCode: item.item_code, itemKey: itemKey(item), itemName: item.name, identifier, label: item.label_name || "Account number", ownerName: validated.name, at: Date.now() });
      if (method === "wallet") window.dispatchEvent(new Event("nolgic:wallet-changed"));
      window.location.href = d.url;
    } catch (e: any) { setError(e.message); setBusy(null); }
  }

  const heroSub = DOMESTIC
    ? "Pay in naira " + NGN_HOW + ". You see the name on the meter or smartcard before any money moves."
    : null;
  const payLine = NGN_ENABLED
    ? "Pay in pounds from the UK, or in naira from inside Nigeria. You see who you’re paying before any money moves."
    : "Pay in pounds, straight from your card. You see who you’re paying before any money moves.";

  const payDisabled =
    busy !== null || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || (!fixedAmount && !amountLocal) || belowMin || aboveMax;

  const countries = [
    {
      code: "NG", name: "Nigeria",
      text: "Electricity from every major DisCo, DStv, GOtv and StarTimes, plus airtime and data on every network.",
      status: NGN_ENABLED && UK_ENABLED ? "Pay in £ from abroad, or in ₦ from inside Nigeria"
        : NGN_ENABLED ? "Pay in ₦ " + NGN_HOW
        : UK_ENABLED ? "Pay in £ from abroad"
        : "Opening soon",
      live: ANY_PAY,
    },
    GH_ENABLED
      ? { code: "GH", name: "Ghana", text: "ECG electricity, DStv and GOtv, MTN, Vodafone and Tigo airtime, plus Surfline and Vodafone broadband.", status: "Pay in £ from abroad", live: true }
      : { code: "GH", name: "Ghana", text: "Electricity, TV, airtime and data are built and on the way.", status: "Coming soon", live: false },
    UK_ENABLED
      ? { code: "+", name: "More soon", text: "Every new country is the same promise: see the name, pay, get delivery — or get your money back.", status: "On the way", live: false }
      : { code: "UK", name: "Pay from the UK", text: "Pay in pounds by card for family back home.", status: "Coming soon", live: false },
  ];

  return (
    <main id="content">
      <SeasonBanner />
      {/* ───────── HERO + PAY FORM ───────── */}
      <section className="max-w-6xl mx-auto px-5 pt-8 sm:pt-14 pb-12 sm:pb-16 grid lg:grid-cols-[1fr_28rem] xl:grid-cols-[1fr_30rem] gap-10 lg:gap-16 items-start">
        <div className="lg:pt-8">
          <NewStrip />
          <h1 className="font-display font-extrabold text-[2.5rem] sm:text-6xl lg:text-[4.25rem] leading-[1.03] tracking-tight max-w-[14ch] sm:max-w-[16ch]">
            {DOMESTIC ? "Light, TV, airtime and data, paid once you confirm." : "The bills back home, paid once you confirm."}
          </h1>
          <p className="text-haze mt-5 sm:mt-6 text-lg leading-relaxed max-w-[34rem]">
            {heroSub ?? <>Electricity, TV, airtime and data for Nigeria and Ghana. {payLine}</>}
          </p>

          {/* Banking-style home: the main actions sit first, then the wallet. */}
          <div className="mt-7 sm:mt-8">
            <QuickActions />
          </div>

          <div className="mt-6 sm:mt-7 max-w-[34rem]">
            <WalletPrompt />
          </div>

          <div className="mt-8 sm:mt-10">
            <VerifyDemo />
          </div>

          <ul className="mt-8 sm:mt-10 grid gap-5 max-w-[34rem]">
            {CHECKS.map((c) => (
              <li key={c.title} className="flex gap-3.5">
                <span className="mt-0.5 shrink-0 w-6 h-6 rounded-full bg-ok/15 text-ok flex items-center justify-center">
                  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span>
                  <span className="block font-display font-bold text-[17px] leading-snug">{c.title}</span>
                  <span className="block text-haze text-[15px] leading-relaxed mt-0.5">{c.text}</span>
                </span>
              </li>
            ))}
          </ul>

          {DOMESTIC && (
            <div className="mt-8 sm:mt-10 flex flex-wrap items-center gap-x-5 gap-y-3">
              <GetOnPlay place="hero" />
              <GetOnTelegram place="hero" />
              <p className="text-haze text-sm max-w-[16rem] leading-snug">Prefer an app or a chat? Same checks, in two taps.</p>
            </div>
          )}

          <p className="hidden lg:block text-haze text-sm mt-10 max-w-[34rem] leading-relaxed">Works with {BRANDS}.</p>
        </div>

        {/* The real payment form */}
        <div id="pay" className="scroll-mt-24 w-full lg:sticky lg:top-24">
          <div className="bg-panel ring-1 ring-line rounded-[28px] shadow-card">
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display font-bold text-xl">Pay a bill</h2>
                {inNgn && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-haze">
                    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M8 10.5V8a4 4 0 018 0v2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                    Secure checkout
                  </span>
                )}
              </div>

              <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-haze" aria-label="How paying works">
                <li>1. Pick the bill</li>
                <li>2. Enter the number</li>
                <li>3. Check the name</li>
                <li>4. Pay</li>
              </ol>

              {!ANY_PAY && (
                <div className="py-10 text-center">
                  <p className="font-display font-bold text-2xl">Payments open very shortly.</p>
                  <p className="text-haze text-sm mt-3 leading-relaxed max-w-xs mx-auto">We&rsquo;re finishing the last checks. Email <a href="mailto:nolgichq@gmail.com?subject=Tell%20me%20when%20Nolgic%20opens" className="text-tungsten underline underline-offset-2">nolgichq@gmail.com</a> and we&rsquo;ll tell you the day it opens.</p>
                </div>
              )}

              {ANY_PAY && (<>
                {/* Progress: this really is a sequence */}
                <ol className="mt-4 flex items-center gap-2 text-xs font-medium" aria-label="Progress">
                  {["Choose bill", "Check recipient", "Pay"].map((label, n) => {
                    const done = stage > n; const now = stage === n;
                    return (
                      <li key={label} className="flex items-center gap-2 flex-1 last:flex-none" aria-current={now ? "step" : undefined}>
                        <span className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold num ${done ? "bg-ok text-white" : now ? "bg-cta text-oncta" : "bg-sunk text-haze"}`}>
                          {done ? <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg> : n + 1}
                        </span>
                        <span className={`${now ? "text-paper" : "text-haze"} hidden min-[380px]:inline whitespace-nowrap`}>{label}</span>
                        {n < 2 && <span className={`h-px flex-1 ${done ? "bg-ok/50" : "bg-line"}`} aria-hidden="true" />}
                      </li>
                    );
                  })}
                </ol>

                {UK_ENABLED && (
                  <div className="mt-5">
                    <p className="text-sm font-medium mb-1.5">Where are you paying from?</p>
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-sunk p-1">
                      {([
                        { k: "gbp", label: "UK or abroad · £", on: UK_ENABLED },
                        { k: "ngn", label: "Nigeria · ₦", on: NGN_ENABLED },
                      ] as const).map((o) => (
                        <button
                          key={o.k}
                          type="button"
                          disabled={!o.on}
                          aria-disabled={!o.on}
                          aria-pressed={payIn === o.k}
                          onClick={() => { if (!o.on) return; setPayIn(o.k); if (o.k === "ngn") { setCountry("NG"); chooseTab("electricity"); } }}
                          className={`rounded-lg px-2 py-2 text-sm font-semibold leading-tight ${
                            !o.on ? "text-haze/60 cursor-not-allowed" : payIn === o.k ? "bg-panel text-paper shadow-sm" : "text-haze hover:text-paper"
                          }`}
                        >
                          {o.label}
                          {!o.on && <span className="block text-[11px] font-normal mt-0.5">Coming soon</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!inNgn && (
                  <div className="mt-5">
                    <p className="text-sm font-medium mb-1.5">Country</p>
                    <div className="flex gap-2 flex-wrap">
                      {allCountries().map((c) => {
                        const on = c.code === "GH" ? GH_ENABLED : true;
                        return (
                          <button
                            key={c.code}
                            type="button"
                            disabled={!on}
                            aria-disabled={!on}
                            aria-pressed={country === c.code}
                            onClick={() => { if (!on) return; setCountry(c.code); chooseTab("electricity"); }}
                            className={`px-3.5 h-10 rounded-full text-sm border font-semibold flex items-center gap-2 ${
                              !on ? "border-line text-haze/60 cursor-not-allowed" : country === c.code ? "bg-paper text-night border-paper" : "border-line text-haze hover:border-paper/40"
                            }`}
                          >
                            {c.name}
                            {!on && <span className="text-[11px] font-normal">Coming soon</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <SavedList ready={loaded && items.length > 0} onPick={applySaved} />
                {giftMode && (
                  <div className="mt-5 flex gap-3 items-start rounded-2xl bg-cta/15 border border-tungsten/40 p-3.5" role="status" data-testid="gift-banner">
                    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0 text-tungsten mt-0.5">{EXTRAS[0].icon}</svg>
                    <p className="text-sm leading-relaxed flex-1">
                      <span className="font-semibold">You&rsquo;re sending a gift{isGiftKey(tab) ? `: ${GIFTS[tab].label.toLowerCase()}` : ""}.</span>{" "}
                      We show the name on the {isGiftKey(tab) && tab === "electricity" ? "meter" : "account"} before you pay. After you pay, you can send it on with your own message.{" "}
                      <button type="button" onClick={() => { setGiftMode(false); setGiftOpen(false); setGiftNote(""); setGiftFrom(""); }} className="underline underline-offset-2 text-haze">Not a gift</button>
                    </p>
                  </div>
                )}

                {/* Step 1 — what */}
                <div className="mt-5" role="group" aria-labelledby="what-label">
                  <p id="what-label" className="text-sm font-medium mb-1.5">What are you paying for?</p>
                  <div className="grid grid-cols-2 gap-2">
                    {TABS.map((t, n) => {
                      const on = tab === t.key;
                      const hint = TAB_HINT[t.key];
                      return (
                        <button
                          key={t.key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => chooseTab(t.key)}
                          className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left min-h-[3.75rem] transition-colors ${
                            on ? "border-tungsten bg-cta/15" : "border-line hover:border-paper/30"
                          }`}
                        >
                          <span className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${on ? "bg-cta text-oncta" : "bg-sunk text-tungsten"}`}>
                            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">{TAB_ICON[t.key]}</svg>
                          </span>
                          <span className="min-w-0">
                            <span className="block font-display font-bold text-[15px] leading-tight text-paper">{hint.title}</span>
                            <span className="block text-xs text-haze leading-tight mt-0.5">{hint.hint}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {EXTRAS.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5" aria-label="More services">
                      {EXTRAS.map((x) => (
                        <a key={x.href} href={x.href}
                          className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full border border-line text-[13px] font-semibold text-paper hover:border-paper/40 hover:bg-sunk">
                          <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" className="text-tungsten">{x.icon}</svg>
                          {x.title}
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="mt-4">
                    <label htmlFor="provider">{LABELS[tab].provider}</label>
                    <select id="provider" value={provider} onChange={(e) => chooseProvider(e.target.value)} disabled={!providers.length}>
                      <option value="">
                        {!loaded ? "Loading…" : providers.length ? "Select…" : "Nothing available here yet"}
                      </option>
                      {providers.map(([name]) => (<option key={name} value={name}>{niceName(name)}</option>))}
                    </select>
                  </div>

                  {provider && plans.length > 1 && (
                    <div className="mt-3">
                      <label htmlFor="plan">{LABELS[tab].plan}</label>
                      <select id="plan" value={item ? itemKey(item) : ""} onChange={(e) => choosePlan(e.target.value)}>
                        <option value="">Select…</option>
                        {plans.map((i) => (
                          <option key={itemKey(i)} value={itemKey(i)}>{i.name}{i.amount > 0 ? ` — ${fmtLocal(i.amount / cfg.fixedAmountDivisor)}` : ""}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {/* Data and TV always have a package list: show it from the start so it is clear where it will appear. */}
                  {!provider && (tab === "data" || tab === "cable") && (
                    <div className="mt-3">
                      <label htmlFor="plan-wait">{LABELS[tab].plan}</label>
                      <select id="plan-wait" disabled value="" onChange={() => {}}>
                        <option value="">{tab === "data" ? "Choose a network first" : "Choose a TV provider first"}</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Step 2 — who */}
                {item && (
                  <div className="mt-5 pt-5 border-t border-line stub-in">
                    <label htmlFor="identifier">{item.label_name || "Account number"}</label>
                    {/* Phone numbers get the phone keypad, meter and smartcard numbers the number pad. */}
                    <input id="identifier" value={identifier}
                      onChange={(e) => { setIdentifier(cleanIdentifier(e.target.value, isNoValidate(item))); setValidated(null); }}
                      placeholder={isNoValidate(item) ? cfg.identifierExamples.phone : cfg.identifierExamples.electricity}
                      type={isNoValidate(item) ? "tel" : "text"}
                      inputMode={isNoValidate(item) ? "tel" : "numeric"}
                      enterKeyHint="go" maxLength={isNoValidate(item) ? 16 : 20}
                      autoComplete={isNoValidate(item) ? "tel" : "off"} autoCorrect="off" autoCapitalize="off" spellCheck={false} />
                    {!isNoValidate(item) && IDENT_HINT[tab] && (
                      <p className="text-xs text-haze mt-2">{IDENT_HINT[tab]}</p>
                    )}
                    {guessedName && provider && guessedName !== provider && (
                      <p className="text-sm text-haze mt-2">
                        This number looks like <strong className="text-paper">{niceName(guessedName)}</strong>.{" "}
                        <button type="button" className="underline text-tungsten" onClick={() => chooseProvider(guessedName)}>Switch to it</button>
                      </p>
                    )}

                    {!fixedAmount && (
                      <div className="mt-3">
                        <label htmlFor="amount">Amount ({cfg.currencySymbol})</label>
                        <input id="amount" value={amountLocal} onChange={(e) => setAmountLocal(e.target.value.replace(/[^\d]/g, ""))} placeholder="5000" inputMode="numeric" enterKeyHint="done" maxLength={7} autoComplete="off" className="num" />
                        {inNgn && (
                          <div className="flex gap-2 flex-wrap mt-2">
                            {QUICK_AMOUNTS.filter((a) => a >= minNgn).map((a) => (
                              <button key={a} type="button" onClick={() => setAmountLocal(String(a))}
                                className={`px-3 h-8 rounded-full border text-sm num ${Number(amountLocal) === a ? "border-tungsten bg-cta/15 font-semibold" : "border-line text-haze hover:text-paper hover:border-paper/30"}`}>
                                {fmtLocal(a)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {fixedAmount && (
                      <p className="text-sm text-haze mt-2.5">{item && item.amount > 0 ? "Price for this plan:" : "Amount due on this account:"} <span className="text-paper font-semibold num">{fmtLocal(fixedLocal)}</span></p>
                    )}
                    {belowMin && (
                      <p className="text-sm text-bad mt-2.5" role="status">Naira payments start at {fmtLocal(minNgn)}. Choose a larger amount or plan.</p>
                    )}
                    {aboveMax && (
                      <p className="text-sm text-bad mt-2.5" role="status">The most you can pay in one go is {fmtLocal(ngnMax)}.</p>
                    )}

                    <button onClick={() => validate()} disabled={busy !== null || !identifier}
                      className="mt-4 w-full h-12 rounded-xl border border-paper/25 font-semibold hover:bg-sunk disabled:opacity-40 disabled:hover:bg-transparent">
                      {busy === "validate" ? "Checking…" : isNoValidate(item) ? "Confirm number" : "Check account name"}
                    </button>

                    {validated && (
                      <div className="mt-4 rounded-2xl bg-ok/10 border border-ok/30 p-4 stub-in" role="status">
                        <p className="text-sm font-semibold text-ok flex items-center gap-1.5">
                          <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          {validated.name ? "Account found" : "Number confirmed"}
                        </p>
                        <p className="font-display text-xl font-bold mt-1 break-words">{validated.name ?? identifier}</p>
                        <p className="text-haze text-sm mt-1 leading-relaxed">Is this who you meant? Once delivered, a token or top-up can&rsquo;t be taken back.</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Step 3 — contact */}
                {validated && (
                  <div className="mt-5 pt-5 border-t border-line stub-in">
                    <label htmlFor="email">Your email (we send your receipt and token here)</label>
                    <input id="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} placeholder="you@example.com" type="email" inputMode="email" enterKeyHint="next" autoComplete="email" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                    <RefBanner />
                    {WA_RECEIPTS && (
                    <div className="mt-3">
                      <label htmlFor="whatsapp">Their mobile number <span className="text-haze font-normal">(optional)</span></label>
                      <input id="whatsapp" value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value.replace(/[^\d+\s]/g, ""))}
                        onBlur={() => setWhatsapp((w) => withCountryCode(w, country))}
                        placeholder={country === "GH" ? "024 123 4567" : "0803 123 4567"} type="tel" inputMode="tel" enterKeyHint="done" maxLength={20} autoComplete="off" />
                      <p className="text-xs text-haze mt-1.5">We&rsquo;ll send them the receipt and token. A Nigerian number with a leading 0 is fine; we add +234 for you.</p>
                    </div>
                    )}
                    <div className="mt-4" data-testid="gift-fields">
                      {giftOpen ? (
                        <div className="rounded-[24px] ring-1 ring-line p-3.5">
                          <p className="text-sm font-semibold">A message for them <span className="text-haze font-normal">(optional)</span></p>
                          <p className="text-xs text-haze mt-0.5 leading-relaxed">After you pay, it goes into a WhatsApp message with the token or receipt, ready to send. It stays on this device.</p>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {OCCASIONS.map((o) => (
                              <button key={o.key} type="button" onClick={() => setGiftNote(o.note)}
                                className="h-8 px-3 rounded-full border border-line text-[13px] font-semibold hover:border-paper/40 hover:bg-sunk">{o.label}</button>
                            ))}
                          </div>
                          <label htmlFor="gift-note-home" className="mt-3">Message</label>
                          <input id="gift-note-home" value={giftNote} onChange={(e) => setGiftNote(cleanText(e.target.value, NOTE_MAX))} maxLength={NOTE_MAX} placeholder="Happy birthday! 🎂" autoComplete="off" />
                          <label htmlFor="gift-from-home" className="mt-2.5">Your name</label>
                          <input id="gift-from-home" value={giftFrom} onChange={(e) => setGiftFrom(cleanText(e.target.value, NAME_MAX))} maxLength={NAME_MAX} placeholder="Emeka" autoComplete="given-name" />
                        </div>
                      ) : (
                        <button type="button" onClick={() => setGiftOpen(true)} className="text-sm font-semibold text-tungsten underline underline-offset-2">Is this a gift? Add a message</button>
                      )}
                    </div>
                  </div>
                )}

                {error && isBackSoon(error) && <BackSoon />}
                {error && !isBackSoon(error) && <div role="alert" className="mt-4 rounded-xl border border-bad/40 bg-bad/10 p-3.5 text-bad text-sm leading-relaxed">{error}</div>}
              </>)}
            </div>

            {/* Receipt stub: appears as soon as there is an amount, tears along the dashed line */}
            {ANY_PAY && validated && (
              <div className="tear bg-sunk rounded-b-3xl px-5 sm:px-6 pt-6 pb-5 sm:pb-6 stub-in">
                {inNgn && billAmount > 0 && (
                  // All-in price first: the total you pay is the headline, and the fee is shown in small print beneath it.
                  <div className="num">
                    <dl className="rounded-[24px] bg-panel ring-1 ring-line divide-y divide-line text-sm">
                      <div className="flex justify-between gap-4 px-4 py-3">
                        <dt className="text-haze break-words min-w-0">{item?.name}</dt>
                        <dd className="shrink-0">{fmtLocal(billAmount)}</dd>
                      </div>
                      <div className="flex justify-between gap-4 px-4 py-3">
                        <dt className="text-haze min-w-0">
                          Service fee
                          <span className="block text-xs mt-0.5">{walletOnly() ? "Keeps Nolgic running." : "Covers Paystack’s card processing and keeps Nolgic running."}</span>
                        </dt>
                        <dd className="shrink-0">{fmtLocal(ngnFee)}</dd>
                      </div>
                      <div className="flex justify-between items-baseline gap-4 px-4 py-3.5">
                        <dt className="font-medium">{cardFee > 0 ? "Total from your wallet" : "Total"}</dt>
                        <dd className="font-display font-bold text-2xl">{fmtLocal(ngnTotal)}</dd>
                      </div>
                    </dl>
                  </div>
                )}
                {newCustomerPct > 0 && (
                  <p className="mt-4 text-sm text-paper font-medium" role="note">
                    {newCustomerOk
                      ? <>Your first order gets {newCustomerPct}% off the service fee. You pay {fmtLocal(ngnTotal)} in total.</>
                      : <>New customer? Your first order gets {newCustomerPct}% off the service fee.</>}
                  </p>
                )}
                <p className="mt-4 text-xs text-haze leading-relaxed">
                  {email
                    ? <>Your receipt and token will be emailed to <span className="text-paper font-medium break-all">{email}</span> and shown on the next page. Check it&rsquo;s right.</>
                    : "Add your email above. We email your receipt and token there, and show them on the next page too."}
                </p>
                {cardFee > 0 && (
                  <div className="mt-4 rounded-[24px] ring-1 ring-line p-3.5 text-sm" role="note">
                    <p className="font-medium">Two ways to pay</p>
                    <p className="text-haze mt-1.5">
                      <span className="text-paper font-medium">From your Nolgic wallet: {fmtLocal(ngnTotal)}</span>, with no card fee.{walletBal === null ? " Sign in to use your wallet." : ""}
                    </p>
                    <p className="text-haze mt-1.5">
                      <span className="text-paper font-medium">By card, bank transfer or USSD: {fmtLocal(cardTotal)}</span>, which includes a {fmtLocal(cardFee)} Paystack fee.
                    </p>
                  </div>
                )}
                {REPEAT_ON && !walletOnly() && inNgn && billAmount > 0 && (
                  <div className="mt-4 rounded-[24px] ring-1 ring-line p-3.5 text-sm">
                    <label className="flex gap-3 items-start cursor-pointer">
                      <input type="checkbox" className="mt-1" checked={repeatMonthly} onChange={(e) => { setRepeatMonthly(e.target.checked); if (!e.target.checked) setRepeatConsent(false); }} />
                      <span className="font-medium">Repeat this bill every month</span>
                    </label>
                    {repeatMonthly && (
                      <>
                        <p className="text-haze text-xs leading-relaxed mt-2">{REPEAT_TERMS}</p>
                        <label className="flex gap-3 items-start cursor-pointer mt-3">
                          <input type="checkbox" className="mt-1" checked={repeatConsent} onChange={(e) => setRepeatConsent(e.target.checked)} />
                          <span>I agree to a monthly charge on my card for this bill, until I cancel.</span>
                        </label>
                      </>
                    )}
                  </div>
                )}
                {inNgn && walletBal !== null && billAmount > 0 && walletBal >= ngnTotal && !(REPEAT_ON && repeatMonthly) && (
                  showPin ? (
                    <div className="mt-3 rounded-[24px] ring-1 ring-line bg-panel p-4" role="group" aria-labelledby="wallet-pin-title">
                      <p id="wallet-pin-title" className="text-sm text-haze">Paying {fmtLocal(ngnTotal)} from your wallet</p>
                      <label htmlFor="wallet-pin" className="mt-1 block text-sm font-semibold text-paper">Enter your 4-digit wallet PIN</label>
                      <input id="wallet-pin" type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={4}
                        value={pinInput} onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                        className="mt-2 w-full h-12 rounded-xl bg-sunk px-4 text-paper text-center text-xl tracking-[0.5em] num" placeholder="••••" />
                      <button onClick={() => pay("wallet", pinInput)} disabled={payDisabled || pinInput.length !== 4}
                        className="mt-3 w-full h-14 rounded-2xl bg-cta text-oncta font-display font-bold text-lg hover:brightness-105 active:brightness-95 disabled:opacity-40 num">
                        {busy === "pay" ? "Paying from your wallet…" : `Confirm ${fmtLocal(ngnTotal)} payment`}
                      </button>
                      <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                        <button type="button" onClick={() => { setShowPin(false); setPinInput(""); }} disabled={busy === "pay"} className="text-haze underline disabled:opacity-40">Cancel</button>
                        <a href="/account#wallet-pin" className="text-tungsten font-semibold underline">Forgot your PIN?</a>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => { setPinInput(""); setShowPin(true); }} disabled={payDisabled}
                      className="mt-3 w-full h-14 rounded-2xl bg-cta text-oncta font-display font-bold text-lg hover:brightness-105 active:brightness-95 disabled:opacity-40 num">
                      {`Pay ${fmtLocal(ngnTotal)} from wallet`}
                    </button>
                  )
                )}
                {inNgn && walletBal !== null && billAmount > 0 && walletBal < ngnTotal && (
                  <p className="mt-3 rounded-xl border border-line bg-panel p-3 text-sm text-haze">
                    Your wallet has {fmtLocal(walletBal)}, which isn&rsquo;t enough for this bill. <a href="/account#topup" className="text-tungsten font-semibold underline">Top up</a> {walletOnly() ? "to pay from your balance." : "to pay from your balance next time, or pay by card now."}
                  </p>
                )}
                {!(walletOnly() && inNgn) && (<>
                <button onClick={() => pay("card")} disabled={payDisabled || (REPEAT_ON && repeatMonthly && !repeatConsent)}
                  className="mt-3 w-full h-14 rounded-2xl bg-cta text-oncta font-display font-bold text-lg hover:brightness-105 active:brightness-95 disabled:opacity-40 disabled:hover:brightness-100 num">
                  {busy === "pay" ? "Opening secure checkout…" : inNgn && billAmount > 0 ? `Pay ${fmtLocal(cardTotal)}` : "Continue to payment"}
                </button>
                </>)}
                {walletOnly() && inNgn && billAmount > 0 && walletBal === null && (
                  <p className="mt-3 rounded-xl border border-line bg-panel p-3 text-sm text-haze">Sign in to pay this bill from your Nolgic wallet. <a href="/account?next=%2F" className="text-tungsten font-semibold underline">Sign in and open your wallet</a></p>
                )}
                <p className="text-haze text-xs mt-3 text-center leading-relaxed">
                  {inNgn
                    ? (tab === "electricity" ? "Your token appears on this page and is emailed to you. " : "") + (walletOnly() ? "Paid from your Nolgic wallet. If delivery fails, you’re refunded automatically." : "Pay by card, bank transfer or USSD. If delivery fails, you’re refunded automatically.")
                    : "Card payment handled by Paystack. If delivery fails, you’re refunded automatically — you can never lose money."}
                </p>
              </div>
            )}
          </div>

        </div>
      </section>

      {/* ───────── MORE THAN ONE BILL: ask to pay, giveaways, exam PINs ───────── */}
      <FeatureShowcase />

      {/* ───────── WHAT YOU CAN PAY ───────── */}
      {/* ───────── FOR NIGERIANS ABROAD ───────── */}
      <section id="abroad" className="max-w-6xl mx-auto px-5 py-10 sm:py-14 scroll-mt-20">
        <div className="grid lg:grid-cols-[1fr_24rem] gap-12 lg:gap-16 items-center">
          <div>
            <h2 className={`${h2} max-w-xl`}>Their light stays on. You pay from wherever you are.</h2>
            <p className="text-haze leading-relaxed mt-6 max-w-lg">
              Pay Mum&rsquo;s electricity, a sibling&rsquo;s DStv or the household&rsquo;s airtime, in naira, from abroad.
              You choose the bill. They don&rsquo;t have to ask, and you don&rsquo;t need a Nigerian bank account.
            </p>
            <ol className="mt-8 space-y-5 max-w-lg">
              <li className="flex gap-4"><span className="num font-display font-bold text-lg w-6 shrink-0">1</span><span className="text-haze leading-relaxed">Pick the bill and the amount, and check the total.</span></li>
              <li className="flex gap-4"><span className="num font-display font-bold text-lg w-6 shrink-0">2</span><span className="text-haze leading-relaxed">We show the registered name on the meter or number. Confirm it, then pay with your card from abroad.</span></li>
              <li className="flex gap-4"><span className="num font-display font-bold text-lg w-6 shrink-0">3</span><span className="text-haze leading-relaxed">It goes to their meter, smartcard or phone number. You get a receipt.</span></li>
            </ol>
            {PFM_ON && (
              <Link href="/ask" className="mt-10 inline-flex items-center h-12 px-6 rounded-xl bg-cta text-oncta font-display font-bold hover:brightness-105">
                Ask someone back home to send you the bill
              </Link>
            )}
          </div>

          {/* Statement-style receipt: straight, like the other banking screens on the site */}
          <div className="rounded-[28px] ring-1 ring-line bg-panel p-7 sm:p-8 shadow-card">
            <p className="font-display font-bold text-xl">Payment receipt</p>
            <p className="text-haze text-sm mt-1">Nolgic · naira</p>
            <dl className="mt-6 divide-y divide-line text-[15px]">
              <div className="flex justify-between py-3"><dt className="text-haze">Paid from</dt><dd>Abroad</dd></div>
              <div className="flex justify-between py-3"><dt className="text-haze">For</dt><dd>Mum, Lagos</dd></div>
              <div className="flex justify-between py-3"><dt className="text-haze">Electricity</dt><dd className="num">₦10,000</dd></div>
              <div className="flex justify-between py-3"><dt className="text-haze">Service fee</dt><dd className="num">Shown before you pay</dd></div>
              <div className="flex justify-between py-3"><dt className="text-haze">Delivered to</dt><dd className="num">Meter ending 4821</dd></div>
            </dl>
            <p className="text-haze text-xs mt-5">Example only. Your receipt shows your own bill and total.</p>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-panel">
        <div className="max-w-6xl mx-auto px-5 py-10 sm:py-14">
          <h2 className={`${h2} max-w-2xl`}>Four things that keep a household running.</h2>
          <ServicesStrip />
          {/* Banking-style product list: one panel, one row per service, the action on the right */}
          <ul className="mt-8 sm:mt-10 rounded-[24px] ring-1 ring-line bg-night divide-y divide-line overflow-hidden">
            {CATEGORIES.map((c, n) => (
              <li key={c.title} className="flex items-center gap-4 p-4 sm:p-5">
                <div className="w-11 h-11 shrink-0 rounded-2xl bg-cta text-oncta flex items-center justify-center">
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">{c.icon}</svg>
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-bold text-lg">{c.title}</h3>
                  <p className="text-haze text-sm leading-relaxed">{c.text}</p>
                  <p className="text-haze/80 text-xs mt-1">{c.names}</p>
                </div>
                {ANY_PAY && (
                  <button type="button" onClick={() => jumpTo(TABS[n].key)}
                    className="shrink-0 h-10 px-4 rounded-xl bg-paper text-night font-semibold text-sm hover:brightness-95">
                    Pay
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ───────── THE PROMISE ───────── */}
      <section className="bg-[#0B1026] text-[#F5F2E9]">
        <div className="max-w-6xl mx-auto px-5 py-10 sm:py-14 grid lg:grid-cols-[1.1fr_1fr] gap-10 lg:gap-20 items-start">
          <h2 className="font-display font-bold text-3xl md:text-[2.6rem] leading-[1.08] tracking-tight max-w-lg">
            You can&rsquo;t pay for something that wasn&rsquo;t delivered.
          </h2>
          <div className="space-y-6 text-[17px] leading-relaxed text-[#C9CEE5]">
            <p>If the provider rejects the payment, we refund you in full, automatically.</p>
            <p>If the provider is slow to confirm, we check it ourselves and either deliver or refund. Your money is never just held.</p>
            <p>If you ever need us, email <a href="mailto:nolgichq@gmail.com" className="text-[#FFB627] underline underline-offset-2">nolgichq@gmail.com</a> with your order number.</p>
          </div>
        </div>
      </section>

      {/* ───────── COUNTRIES ───────── */}
      {!DOMESTIC && (
      <section id="countries" className="max-w-6xl mx-auto px-5 py-10 sm:py-14 scroll-mt-20">
        <h2 className={`${h2} max-w-2xl`}>{DOMESTIC ? "One tool for paying bills across Africa. Starting in Nigeria." : "One tool for paying bills across Africa. Starting with two countries."}</h2>
        {/* One panel, one row per country, like the service list on the home page */}
        <div className="mt-10 sm:mt-12 rounded-[24px] ring-1 ring-line bg-panel px-5 sm:px-6">
          {countries.map((c) => (
            <div key={c.name} className="grid sm:grid-cols-[3rem_1fr_auto] gap-x-6 gap-y-2 items-start sm:items-center py-6 border-b border-line last:border-b-0">
              <span className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-bold ${c.live ? "bg-paper text-night" : "border border-dashed border-paper/40 text-haze"}`}>{c.code}</span>
              <div>
                <h3 className="font-display font-bold text-xl">{c.name}</h3>
                <p className="text-haze leading-relaxed mt-1 max-w-xl">{c.text}</p>
              </div>
              <span className={`justify-self-start sm:justify-self-end text-sm font-semibold px-3 h-8 inline-flex items-center rounded-full ${c.live ? "bg-ok/15 text-ok" : "bg-sunk text-haze"}`}>{c.status}</span>
            </div>
          ))}
        </div>
      </section>
      )}

      {/* ───────── STORY / COMING SOON ───────── */}
      {DOMESTIC ? null : (
      <section className="max-w-2xl mx-auto px-5 pb-6">
        <h2 className={`${h2} mb-5`}>Every Sunday call ends the same way.</h2>
        <div className="text-haze text-lg leading-relaxed space-y-4">
          <p>&ldquo;NEPA has taken the light.&rdquo; &ldquo;The DSTV has expired.&rdquo; &ldquo;Send me credit.&rdquo; If you&rsquo;re abroad, you know the list — and the old routine: send money through an app, lose a chunk to fees and rates, then wait and hope somebody queues at the right kiosk.</p>
          <p>Nolgic skips the middle. You&rsquo;re not sending money — you&rsquo;re buying the actual thing: the token, the subscription, the top-up, delivered straight to the meter, decoder or phone once paid. The price you see is everything you pay.</p>
          <p className="text-paper font-semibold">Designed in London — because we make the same Sunday calls.</p>
        </div>
      </section>
      )}

      {/* ───────── FAQ ───────── */}
      <section id="faq" className="max-w-2xl mx-auto px-5 pt-10 sm:pt-14 pb-14 sm:pb-20 scroll-mt-20">
        <h2 className={`${h2} mb-8`}>Questions, answered.</h2>
        <div className="border-t border-line">
          {FAQS.map((f) => (
            <details key={f.q} className="border-b border-line group">
              <summary className="font-display font-semibold text-[17px] cursor-pointer list-none flex justify-between items-center gap-4 py-5 [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="shrink-0 w-7 h-7 rounded-full bg-sunk text-tungsten flex items-center justify-center text-lg leading-none group-open:rotate-45 transition-transform" aria-hidden="true">+</span>
              </summary>
              <p className="text-haze leading-relaxed pb-5 pr-10">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([
        { "@context": "https://schema.org", "@type": "Organization", name: "Nolgic", url: process.env.NEXT_PUBLIC_APP_URL ?? "https://nolgic.com", logo: `${process.env.NEXT_PUBLIC_APP_URL ?? "https://nolgic.com"}/logo.svg`, email: "nolgichq@gmail.com" },
        { "@context": "https://schema.org", "@type": "WebSite", name: "Nolgic", url: process.env.NEXT_PUBLIC_APP_URL ?? "https://nolgic.com" },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ]) }} />

      <footer className="border-t border-line bg-panel">
        <div className="max-w-6xl mx-auto px-5 py-12 grid sm:grid-cols-[1.4fr_1fr_1fr] gap-10 text-sm text-haze leading-relaxed">
          <div>
            <Logo size="sm" />
            <p className="mt-4 max-w-xs">Nolgic sells prepaid digital products (tokens, subscriptions, top-ups). It is not a money transfer service.</p>
          </div>
          <div>
            <p className="font-semibold text-paper mb-3">Nolgic</p>
            <ul className="[&_a]:inline-flex [&_a]:items-center [&_a]:min-h-[40px]">
              <li><Link href="/#pay" className="hover:text-paper">Pay a bill</Link></li>
              {EXTRAS.map((x) => <li key={x.href}><a href={x.href} className="hover:text-paper">{x.title}</a></li>)}
              <li><Link href="/#how" className="hover:text-paper">How it works</Link></li>
              <li><Link href="/#faq" className="hover:text-paper">FAQ</Link></li>
              <li><GetOnPlay place="footer" variant="link" /></li>
              <li><GetOnTelegram place="footer" variant="link" /></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-paper mb-3">Help</p>
            <ul className="[&_a]:inline-flex [&_a]:items-center [&_a]:min-h-[40px]">
              {process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "1" && <li><Link href="/account" className="hover:text-paper">My account</Link></li>}
              <li><Link href="/find-order" className="hover:text-paper">Find my order or token</Link></li>
              <li><Link href="/blog" className="hover:text-paper">Blog: how to pay bills</Link></li>
              <li><a href="mailto:nolgichq@gmail.com" className="hover:text-paper">nolgichq@gmail.com</a></li>
              <li><Link href="/legal" className="hover:text-paper">Terms, refunds &amp; privacy</Link></li>
            </ul>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-5 pb-10 text-xs text-haze"><p>© {new Date().getFullYear()} Nolgic · The 36th Solutions Ltd, Abuja, Nigeria</p><p className="mt-1">Payments are processed by Paystack and Flutterwave. Nolgic is a verified merchant on Flutterwave.</p></div>
      </footer>
    </main>
  );
}
