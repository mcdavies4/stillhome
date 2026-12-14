"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// A "Pay a bill" button at the bottom left, the mirror of the Help button on the right.
// It goes to the guided bill bot at /bot. Hidden on that page, where it would only repeat the title.
// On phones it sits above the bottom tab bar (bottom-24), so it is visible there too.
export default function PayBillLauncher() {
  const path = usePathname();
  if (path === "/bot" || path.startsWith("/bot/")) return null;
  return (
    <Link
      href="/bot"
      aria-label="Pay a bill: electricity, TV, airtime or data"
      className="fixed left-4 bottom-24 sm:bottom-5 z-50 h-14 w-14 sm:w-auto sm:pl-4 sm:pr-5 rounded-full bg-panel border-2 border-cta text-paper font-display font-bold shadow-card flex items-center justify-center sm:justify-start gap-2 hover:brightness-110 active:brightness-95"
    >
      <span aria-hidden="true" className="text-cta text-lg leading-none">₦</span>
      <span className="hidden sm:inline">Pay a bill</span>
    </Link>
  );
}
