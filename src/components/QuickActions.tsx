// The row of big action tiles at the top of the home screen, like the main actions in a banking app.
// Each tile opens the payment form with that bill in mind. Words are plain: Pay, Renew, Top up.

const ACTIONS: { label: string; hint: string; href: string; icon: string }[] = [
  { label: "Electricity", hint: "Pay a meter", href: "#pay", icon: "M13 2L4 14h7l-1 8 9-12h-7z" },
  { label: "DStv", hint: "Renew", href: "#pay", icon: "M3 7h18v11H3zM8 21h8" },
  { label: "GOtv", hint: "Renew", href: "#pay", icon: "M3 7h18v11H3zM8 21h8" },
  { label: "Airtime", hint: "Top up", href: "#pay", icon: "M12 3v18M3 12h18" },
  { label: "Data", hint: "Buy a bundle", href: "#pay", icon: "M4 12a8 8 0 0116 0M7 12a5 5 0 0110 0M10 12a2 2 0 014 0" },
];

export default function QuickActions() {
  return (
    <nav aria-label="Pay a bill" className="grid grid-cols-5 gap-2 sm:gap-3 max-w-[34rem]">
      {ACTIONS.map((a) => (
        <a key={a.label} href={a.href} className="group flex flex-col items-center gap-2 rounded-2xl bg-panel ring-1 ring-line px-1 py-4 text-center hover:ring-tungsten focus-visible:outline-2 focus-visible:outline-tungsten">
          <span className="w-11 h-11 rounded-full bg-cta text-oncta flex items-center justify-center" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24"><path d={a.icon} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span className="font-display font-bold text-[13px] leading-tight text-paper">{a.label}</span>
          <span className="text-[11px] leading-tight text-haze">{a.hint}</span>
        </a>
      ))}
    </nav>
  );
}
