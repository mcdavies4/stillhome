"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readAcctEmail } from "@/lib/account-client";

// Pitch for a Nolgic wallet. Optional: paying by card or bank transfer never needs an account.
// Guests see the pitch and can create an account. Signed-in customers without a wallet see "Open your wallet".
// Shown only when accounts are switched on (NEXT_PUBLIC_ACCOUNTS_ENABLED=1) and the customer has no wallet yet.
export default function WalletPrompt() {
  const enabled = process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "1";
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const email = readAcctEmail();
    setSignedIn(!!email);
    if (!email) { setShow(true); return; }   // guest: pitch the wallet, sign-up is optional
    let live = true;
    fetch("/api/account/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && d.wallet === null) setShow(true); })
      .catch(() => { /* accounts unavailable: show nothing */ });
    return () => { live = false; };
  }, [enabled]);

  if (!enabled || !show) return null;

  return (
    <section aria-labelledby="wallet-prompt-title" className="rounded-2xl border-2 border-tungsten/60 bg-tungsten/10 p-5 sm:p-6">
      <h2 id="wallet-prompt-title" className="font-display font-bold text-lg text-paper">
        {signedIn ? "Pay your bills from one balance" : "Pay your bills from one balance, with a Nolgic wallet"}
      </h2>
      <ul className="mt-3 space-y-2 text-sm text-haze leading-relaxed">
        <li>Fund it by bank transfer or card, from ₦500.</li>
        <li>Pay for electricity, DSTV, airtime or data in one tap.</li>
        <li>If a delivery fails, the money goes back to your wallet.</li>
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/account" className="inline-flex h-11 items-center px-5 rounded-xl bg-cta text-oncta font-display font-bold hover:brightness-105">
          {signedIn ? "Open my wallet" : "Create a free wallet"}
        </Link>
        <span className="text-xs text-haze">Optional. You can keep paying by card any time.</span>
      </div>
    </section>
  );
}
