"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { acctSignedIn } from "@/lib/account-client";

// Header bell: the signed-in customer's latest wallet movements (top-ups, payments, refunds).
// A dot shows when there is activity newer than the last time the panel was opened on this browser.
type Item = { kind: "credit" | "debit"; amountNgn: number; note: string; at: string };

const SEEN_KEY = "nolgic:activity-seen";
const NAIRA = (n: number) => `₦${Math.round(Math.abs(n)).toLocaleString("en-NG")}`;
const WHEN = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

export default function ActivityBell() {
  const enabled = process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "1";
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [unread, setUnread] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    setSignedIn(acctSignedIn());
    let live = true;
    fetch("/api/account/wallet/activity", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live) return;
        const list: Item[] = Array.isArray(d?.activity) ? d.activity : [];
        setItems(list);
        const seen = Number(localStorage.getItem(SEEN_KEY) ?? 0);
        setUnread(list.length > 0 && new Date(list[0].at).getTime() > seen);
      })
      .catch(() => { if (live) setItems([]); });
    return () => { live = false; };
  }, [enabled]);

  // Close on Escape or a tap outside the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open]);

  if (!enabled) return null;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items?.length) {
      try { localStorage.setItem(SEEN_KEY, String(new Date(items[0].at).getTime())); } catch { /* storage off: dot stays */ }
      setUnread(false);
    }
  }

  return (
    <div ref={wrap} className="static sm:relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? "Activity, new items" : "Activity"}
        aria-expanded={open}
        aria-haspopup="true"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-sunk text-paper hover:bg-panel"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M10 19a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        {unread && <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-cta ring-2 ring-night" />}
      </button>

      {open && (
        <div role="dialog" aria-label="Your activity"
          className="absolute inset-x-3 top-full z-50 mt-2 rounded-[24px] bg-panel p-4 ring-1 ring-line shadow-card sm:inset-x-auto sm:right-0 sm:top-12 sm:mt-0 sm:w-[360px]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Activity</h2>
            <Link href="/account#acct-activity" className="text-sm font-semibold text-cta underline underline-offset-4">See all</Link>
          </div>

          {!signedIn && (
            <p className="mt-3 text-sm leading-relaxed text-haze">
              Sign in to see your top-ups, payments and refunds here. <Link href="/account" className="font-semibold text-paper underline underline-offset-4">Sign in</Link>
            </p>
          )}
          {signedIn && items === null && <p className="mt-3 text-sm text-haze" aria-busy="true">Loading…</p>}
          {signedIn && items !== null && items.length === 0 && (
            <p className="mt-3 text-sm leading-relaxed text-haze">No activity yet. Top-ups and payments will show up here.</p>
          )}
          {signedIn && items && items.length > 0 && (
            <ul className="mt-3 grid max-h-[60vh] list-none gap-2 overflow-y-auto p-0">
              {items.slice(0, 8).map((a, i) => {
                const credit = a.kind === "credit";
                return (
                  <li key={i} className="flex items-center gap-3 rounded-2xl bg-sunk px-3 py-2.5">
                    <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${credit ? "bg-ok/15 text-ok" : "bg-haze/15 text-haze"}`}>
                      {credit ? "↓" : "↑"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{a.note || (credit ? "Money in" : "Payment")}</div>
                      <div className="text-xs text-haze">{WHEN(a.at)}</div>
                    </div>
                    <div className={`num text-sm font-bold ${credit ? "text-ok" : "text-paper"}`}>{credit ? "+" : "−"}{NAIRA(a.amountNgn)}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
