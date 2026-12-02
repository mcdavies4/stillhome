import type { Metadata } from "next";
import BillBot from "@/components/BillBot";

const title = "Pay a bill | Nolgic";
const description = "Pay electricity, DStv, GOtv, airtime and data in naira in a few taps. You see the name and the total before you pay.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/bot" },
  openGraph: {
    title,
    description,
    url: "/bot",
    siteName: "Nolgic",
    type: "website",
    images: [{ url: "/og-v2.png", width: 1200, height: 630, alt: "Nolgic: pay bills in Nigeria" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og-v2.png"] },
};

export default function BotPage() {
  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <h1 className="text-2xl font-semibold">Pay a bill</h1>
      <p className="mt-1 text-haze">Answer a few questions. You see the name and the total before you pay.</p>
      <div className="mt-6">
        <BillBot />
      </div>
    </main>
  );
}
