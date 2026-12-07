"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readAcctEmail } from "@/lib/account-client";

// Header pill showing the signed-in customer's wallet balance. Shown on every screen size, hidden for guests,
// customers without a wallet, and whenever accounts are switched off. It refreshes when the tab regains focus
// and when any page dispatches "nolgic:wallet-changed" (after a top-up or a wallet payment).
export default function WalletPill() {
  const enabled = process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "1";
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || !readAcctEmail()) return;
    let live = true;
    const load = () => {
      fetch("/api/account/wallet", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!live) return;
          setBalance(d?.wallet && typeof d.balance === "number" ? d.balance : null);
        })
        .catch(() => { /* accounts unavailable: show nothing */ });
    };
    load();
    window.addEventListener("focus", load);
    window.addEventListener("nolgic:wallet-changed", load);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("nolgic:wallet-changed", load);
    };
  }, [enabled]);

  if (!enabled || balance === null) return null;
  const amount = `₦${balance.toLocaleString("en-NG")}`;
  const low = balance < 1000;

  return (
    <Link
      href="/account#topup"
      aria-label={`Wallet balance ${amount}. Top up`}
      className={`hidden sm:inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border px-3 font-display font-semibold text-paper hover:brightness-110 ${low ? "border-amber-500/70 bg-amber-500/10" : "border-tungsten/60 bg-tungsten/10"}`}
    >
      <span className="hidden sm:inline text-haze text-xs">{low ? "Low balance" : "Wallet"}</span>
      <span className="num">{amount}</span>
    </Link>
  );
}
