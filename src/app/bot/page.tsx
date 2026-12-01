import type { Metadata } from "next";
import BillBot from "@/components/BillBot";

export const metadata: Metadata = {
  title: "Pay a bill | Nolgic",
  description: "Pay electricity, DStv, GOtv, airtime and data in naira in a few taps. You see the name and the total before you pay.",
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
