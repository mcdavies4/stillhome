import Link from "next/link";
import { christmasOn } from "@/lib/seasonal";
import Analytics from "@/components/Analytics";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import ThemeToggle from "@/components/ThemeToggle";
import WalletPill from "@/components/WalletPill";
import ActivityBell from "@/components/ActivityBell";
import MoreMenu from "@/components/MoreMenu";
import Logo from "@/components/Logo";
import RecentToast from "@/components/RecentToast";
import SupportChat from "@/components/SupportChat";
import PayBillLauncher from "@/components/PayBillLauncher";
import AndroidBanner from "@/components/AndroidBanner";
import StatusBar from "@/components/StatusBar";
import RefCapture from "@/components/RefCapture";
import RepCapture from "@/components/RepCapture";
import GuidedTour from "@/components/GuidedTour";
import { Suspense } from "react";
import { playUrl, telegramUrl } from "@/lib/app-links";
import { themeInitScript } from "@/lib/theme-time";
import MobileTabBar from "@/components/MobileTabBar";
import PwaRegister from "@/components/PwaRegister";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";

const BASE = process.env.NEXT_PUBLIC_APP_URL ?? "https://stillhome-ten.vercel.app";

// Phones must render at their own width. Without this, mobile browsers show the desktop layout scaled down.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(BASE),
  verification: {
    other: { "business-profile-verification": "FG0v7VOjEtH36QNPTVIILUo3XcqqB4znCL2iV9Gmx50" },
  },
  title: {
    default: "Nolgic — pay light, DSTV, airtime & data in Nigeria, in naira",
    template: "%s — Nolgic",
  },
  description:
    "Buy electricity tokens, DSTV, GOTV, airtime and data in Nigeria. See the account name before you pay. Delivered in seconds, with an automatic refund if delivery fails.",
  keywords: [
    "buy electricity token Nigeria",
    "pay NEPA bill online",
    "pay prepaid meter online Nigeria",
    "DSTV subscription payment Nigeria",
    "pay GOTV online",
    "buy MTN airtime online",
    "buy data bundle Nigeria",
    "pay bills with bank transfer Nigeria",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: BASE,
    siteName: "Nolgic",
    title: "Nolgic — light, TV, airtime and data, paid in seconds.",
    description:
      "Pay light, TV, airtime and data in Nigeria. Name-check before you pay, delivered in seconds.",
    images: [{ url: "/og-v2.png", width: 1200, height: 630, alt: "Nolgic — pay bills in Nigeria" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Nolgic — pay light, DSTV, airtime & data in Nigeria",
    description:
      "Name-check before you pay. Delivered in seconds. Automatic refund if delivery fails.",
    images: ["/og-v2.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16.png", type: "image/png", sizes: "16x16" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};



export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning data-season={christmasOn() ? "christmas" : undefined}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-WDJCN3DV"></script>
        <script
          dangerouslySetInnerHTML={{
            __html: "window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date());",
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Instrument+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap"
        />
      </head>
      <body className="pb-[calc(4.25rem+env(safe-area-inset-bottom))] sm:pb-0">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-cta focus:text-oncta font-semibold"
        >
          Skip to content
        </a>
        <AndroidBanner />
        <StatusBar />
        <Suspense fallback={null}><GuidedTour /></Suspense>
        <RefCapture />
        <RepCapture />
        <nav className="sticky top-0 z-50 bg-panel/95 backdrop-blur-md border-b border-line">
          <div className="max-w-6xl mx-auto px-4 sm:px-5 h-16 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 min-h-11" aria-label="Nolgic home">
              <Logo />
            </Link>
            <div className="flex items-center gap-1 sm:gap-2 text-sm">
              {/* The extra services: on a phone they are one tap away in the pay card, so the bar stays short. */}
              {process.env.NEXT_PUBLIC_BULK_ENABLED === "1" && (<Link href="/bulk" className="hidden sm:block px-3 py-2 rounded-lg text-haze hover:text-paper">Bulk airtime</Link>)}
              {process.env.NEXT_PUBLIC_EXAMS_ENABLED === "1" && (<Link href="/exams" className="hidden sm:block px-3 py-2 rounded-lg text-haze hover:text-paper">Exam PINs</Link>)}
              {process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1" && (<Link href="/ask" className="hidden md:block px-3 py-2 rounded-lg text-haze hover:text-paper">Ask someone to pay</Link>)}
              {process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1" && (<Link href="/giveaway/link" className="hidden lg:block px-3 py-2 rounded-lg text-haze hover:text-paper">Giveaways</Link>)}
              <MoreMenu items={[
                { href: "/#how", label: "How it works" },
                { href: "/?tour=1", label: "Quick tour" },
                { href: "/#faq", label: "FAQ" },
                { href: "/gift", label: "Send a gift" },
                ...(process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1" ? [
                  { href: "/ask", label: "Ask someone to pay" },
                  { href: "/giveaway/link", label: "Giveaway link: let them choose" },
                  { href: "/giveaway", label: "Run a giveaway" },
                ] : []),
                ...(process.env.NEXT_PUBLIC_PAYFORME_ENABLED === "1" && process.env.NEXT_PUBLIC_BILLSLINK_ENABLED === "1" ? [{ href: "/for", label: "Get a bills link" }] : []),
                ...(process.env.NEXT_PUBLIC_EXAMS_ENABLED === "1" ? [{ href: "/exams", label: "JAMB & WAEC PINs" }] : []),
                { href: "/proof", label: "Proof: delivery numbers" },
                { href: "/find-order", label: "Find my order or token" },
                ...(process.env.NEXT_PUBLIC_RECURRING_ENABLED === "1" ? [{ href: "/plans", label: "Manage monthly payments" }] : []),
                { href: playUrl("header"), label: "Get the Android app", external: true },
                ...(telegramUrl("header") ? [{ href: telegramUrl("header") as string, label: "Buy on Telegram", external: true }] : []),
                { href: "/blog", label: "Blog: how to pay bills" },
                { href: "/legal", label: "Terms, refunds & privacy" },
              ]} />
              <WalletPill />
              <ActivityBell />
              {process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "1" && (
                <Link
                  href="/account"
                  aria-label="My account"
                  className="inline-flex h-10 w-10 sm:w-auto items-center justify-center sm:justify-start gap-2 whitespace-nowrap rounded-xl border border-tungsten/60 bg-tungsten/10 sm:px-3 font-display font-semibold text-paper hover:bg-tungsten/20"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0 text-tungsten">
                    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
                    <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <span className="hidden sm:inline">My account</span>
                </Link>
              )}
              {/* The light/dark switch is hidden on phones so the header and the Pay a bill button fit on screen. */}
              <div className="hidden sm:block"><ThemeToggle /></div>
              <a
                href="/#pay"
                className="ml-1 px-3.5 sm:px-4 h-10 inline-flex items-center whitespace-nowrap rounded-xl bg-cta text-oncta font-display font-bold hover:brightness-105 active:brightness-95"
              >
                Pay a bill
              </a>
            </div>
          </div>
        </nav>
        {children}
        <RecentToast />
        <SupportChat />
        <PayBillLauncher />
        <MobileTabBar />
        <PwaRegister />
        <Analytics />
        <VercelAnalytics />
      </body>
    </html>
  );
}
