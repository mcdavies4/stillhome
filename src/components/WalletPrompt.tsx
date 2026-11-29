"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readAcctEmail } from "@/lib/account-client";

// Home page card for signed-in customers who have no Nolgic wallet yet. Optional, never blocks paying.
// Shows nothing to anyone who is not signed in on this device, or who already has a wallet.
export default function WalletPrompt() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!readAcctEmail()) return;
    let live = true;
    fetch("/api/account/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && d.wallet === null) setShow(true); })
      .catch(() => { /* not signed in or accounts off: show nothing */ });
    return () => { live = false; };
  }, []);

  if (!show) return null;
  return (
    <section aria-labelledby="wallet-prompt-title" className="mt-5 rounded-2xl border border-line bg-panel p-4">
      <h2 id="wallet-prompt-title" className="font-display font-bold text-base text-paper">Open your Nolgic wallet</h2>
      <p className="mt-1 text-sm text-haze leading-relaxed">
        Fund it by bank transfer and pay your bills from your balance. Takes about a minute. You can still pay by card any time.
      </p>
      <Link href="/account" className="mt-3 inline-flex h-10 items-center px-4 rounded-xl bg-cta text-oncta font-display font-bold hover:brightness-105">
        Open a wallet
      </Link>
    </section>
  );
}
