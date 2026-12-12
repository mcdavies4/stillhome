import { christmasOn } from "@/lib/seasonal";

export default function SeasonBanner() {
  if (!christmasOn()) return null;
  return (
    <div className="max-w-6xl mx-auto px-5 pt-6">
      <div className="rounded-2xl bg-panel border border-line px-5 py-4 flex items-center gap-3">
        <span aria-hidden="true" className="text-2xl">🎄</span>
        <p className="text-paper">
          <span className="font-semibold">Merry Christmas from Nolgic.</span>{" "}
          <span className="text-haze">Light, TV, airtime and data, paid from your wallet.</span>
        </p>
      </div>
    </div>
  );
}
