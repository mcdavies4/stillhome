"use client";
// A short, optional tour of what Nolgic does. Nothing opens by itself except one small "Quick tour" pill
// for a first-time visitor on this device, which can be closed in one tap and never comes back once closed.
// Opens from the menu ("Quick tour", which links to /?tour=1) or from the pill.
// Each link only appears when its own switch is on, the same switches the menu and home page use.

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const SEEN_KEY = "nolgic_tour_done";

type Stop = { href: string; title: string; text: string };

function stops(): Stop[] {
  const list: (Stop | false)[] = [
    { href: "/", title: "Pay a bill now", text: "Airtime, data, electricity and TV. Pay in naira, with the total shown before you pay." },
    process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1" && { href: "/ask", title: "Ask someone to pay", text: "Family abroad can pay a bill for you with one link. You don't need their card details." },
    process.env.NEXT_PUBLIC_EXAMS_ENABLED === "1" && { href: "/exams", title: "JAMB and WAEC PINs", text: "Buy a PIN in seconds, or have a parent or sponsor pay for it." },
    process.env.NEXT_PUBLIC_BULK_ENABLED === "1" && { href: "/bulk", title: "Bulk airtime", text: "Top up many numbers in one go, for staff or events." },
    { href: "/#how", title: "How it works", text: "The steps from payment to delivery, and what happens if something fails." },
  ];
  return list.filter(Boolean) as Stop[];
}

function markSeen() {
  try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* private browsing: fine, the pill just shows again */ }
}

export default function GuidedTour() {
  const [open, setOpen] = useState(false);
  const [pill, setPill] = useState(false);
  const pathname = usePathname();
  const tourParam = useSearchParams().get("tour");

  // Menu link to /?tour=1 opens the tour on any page.
  useEffect(() => {
    if (tourParam === "1") { setOpen(true); setPill(false); }
  }, [tourParam]);

  // The pill is offered once, to a first-time visitor on this device, and never on admin pages.
  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(SEEN_KEY) === "1"; } catch { /* treat as not seen */ }
    if (!seen && !pathname.startsWith("/admin")) setPill(true);
  }, [pathname]);

  // Escape closes the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    setPill(false);
    markSeen();
  }

  if (pathname.startsWith("/admin")) return null;

  if (!open) {
    if (!pill) return null;
    return (
      <div className="hidden sm:flex fixed bottom-4 right-4 z-40 items-center gap-1 rounded-full bg-panel border border-line shadow-lg pl-4 pr-1 py-1 text-sm">
        <button type="button" onClick={() => { setPill(false); setOpen(true); }} className="h-9 font-semibold text-paper hover:underline">
          New here? Quick tour
        </button>
        <button type="button" onClick={close} aria-label="Dismiss the quick tour" className="h-9 w-9 rounded-full text-haze hover:text-paper">
          ×
        </button>
      </div>
    );
  }

  const list = stops();
  return (
    <div role="dialog" aria-labelledby="tour-title" className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[22rem] z-50 rounded-2xl bg-panel border border-line shadow-xl p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 id="tour-title" className="font-display font-bold text-lg text-paper">A quick tour of Nolgic</h2>
        <button type="button" onClick={close} aria-label="Close the tour" className="h-9 w-9 -mt-1 -mr-2 rounded-full text-haze hover:text-paper">×</button>
      </div>
      <ul className="mt-3 space-y-3">
        {list.map((s) => (
          <li key={s.href + s.title}>
            <Link href={s.href} onClick={close} className="block rounded-xl px-3 py-2 hover:bg-sunk">
              <span className="block font-semibold text-paper">{s.title}</span>
              <span className="block text-sm text-haze">{s.text}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end">
        <button type="button" onClick={close} className="h-10 px-4 rounded-xl border border-paper/25 font-semibold hover:bg-sunk">Done</button>
      </div>
    </div>
  );
}
