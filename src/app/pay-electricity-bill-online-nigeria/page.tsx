import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pay electricity bill online in Nigeria | Nolgic",
  description: "Pay your prepaid or postpaid electricity bill online in naira with Nolgic. The all-in price is shown at checkout, and your money is refunded automatically if the token isn't delivered.",
  alternates: { canonical: "/pay-electricity-bill-online-nigeria" },
};

export default function Page() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-paper">
      <h1 className="font-display font-bold text-3xl leading-tight">Pay electricity bill online in Nigeria</h1>
      <p className="mt-4 text-haze leading-relaxed">Pay your prepaid or postpaid electricity bill online in naira with Nolgic. The all-in price is shown at checkout, and your money is refunded automatically if the token isn't delivered.</p>
      <ol className="mt-8 space-y-4">
        <li className="flex gap-3"><span className="font-display font-bold text-cta">1</span><span>Choose your electricity distribution company and enter your meter number.</span></li>
        <li className="flex gap-3"><span className="font-display font-bold text-cta">2</span><span>See the all-in price at checkout, before you pay.</span></li>
        <li className="flex gap-3"><span className="font-display font-bold text-cta">3</span><span>Pay in naira, from your Nolgic wallet or by card.</span></li>
        <li className="flex gap-3"><span className="font-display font-bold text-cta">4</span><span>If the token isn't delivered, your money is refunded automatically.</span></li>
      </ol>
      <Link href="/" className="mt-10 inline-flex h-12 items-center rounded-xl bg-cta px-6 font-semibold text-oncta">Start a payment</Link>
    </main>
  );
}
