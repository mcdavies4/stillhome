"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Phone-only navigation: a fixed bar along the bottom, like a banking app.
// Five tabs with Pay in the centre as the one raised, bright action.
const TABS = [
  { href: "/", label: "Home", match: (p: string) => p === "/" },
  { href: "/account", label: "Wallet", match: (p: string) => p.startsWith("/account") },
  { href: "/#pay", label: "Pay", match: (p: string) => p.startsWith("/bot") || p.startsWith("/for") || p.startsWith("/bulk") },
  { href: "/find-order", label: "Orders", match: (p: string) => p.startsWith("/find-order") || p.startsWith("/order") },
  { href: "/#faq", label: "Help", match: (p: string) => p.startsWith("/legal") },
];

function Icon({ name }: { name: string }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (name === "Home") return <svg {...common}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></svg>;
  if (name === "Pay") return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
  if (name === "Wallet") return <svg {...common}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 15h2" /></svg>;
  if (name === "Orders") return <svg {...common}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01" /></svg>;
}

export default function MobileTabBar() {
  const path = usePathname() || "/";
  return (
    <nav aria-label="Main" className="sm:hidden fixed bottom-0 inset-x-0 z-50 border-t border-line bg-panel/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
      <ul className="grid grid-cols-5 h-[4.25rem]">
        {TABS.map((t) => {
          const active = t.match(path);
          const isPay = t.label === "Pay";
          return (
            <li key={t.label} className="flex justify-center">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={
                  isPay
                    ? "-mt-5 flex flex-col items-center gap-1 text-[11px] font-display font-bold text-paper"
                    : `flex flex-col items-center justify-center gap-1 w-full text-[11px] font-display font-semibold ${active ? "text-cta" : "text-haze"}`
                }
              >
                {isPay ? (
                  <span className="grid place-items-center h-14 w-14 rounded-full bg-cta text-oncta shadow-card">
                    <Icon name="Pay" />
                  </span>
                ) : (
                  <Icon name={t.label} />
                )}
                <span>{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
