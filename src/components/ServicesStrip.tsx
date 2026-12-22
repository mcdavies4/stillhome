// A slow, looping row of every service Nolgic sells. It moves on its own, pauses on hover,
// and stops for anyone who has reduced motion turned on. Fixed height, so the page never grows.
// Names only: no third-party logos.
const SERVICES = [
  { name: "Electricity", hint: "Prepaid tokens" },
  { name: "DStv", hint: "TV" },
  { name: "GOtv", hint: "TV" },
  { name: "StarTimes", hint: "TV" },
  { name: "MTN", hint: "Airtime and data" },
  { name: "Airtel", hint: "Airtime and data" },
  { name: "Glo", hint: "Airtime and data" },
  { name: "9mobile", hint: "Airtime and data" },
];

const css = `
@keyframes nolgicServicesMarquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
.nolgic-marquee { display: flex; width: max-content; animation: nolgicServicesMarquee 28s linear infinite; }
.nolgic-marquee-wrap:hover .nolgic-marquee { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .nolgic-marquee { animation: none; }
  .nolgic-marquee-wrap { overflow-x: auto; }
}
`;

function Row({ hidden }: { hidden?: boolean }) {
  return (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 gap-3 pr-3">
      {SERVICES.map((s) => (
        <li key={s.name} className="shrink-0 min-w-[9.5rem] rounded-2xl ring-1 ring-line bg-night px-4 py-3">
          <p className="font-display font-bold text-base">{s.name}</p>
          <p className="text-haze text-xs mt-0.5">{s.hint}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ServicesStrip() {
  return (
    <div className="mt-8 sm:mt-10 -mx-5">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className="nolgic-marquee-wrap overflow-hidden px-5 pb-2" role="region" aria-label="Services Nolgic sells">
        {/* Two identical copies side by side, so the loop joins seamlessly */}
        <div className="nolgic-marquee">
          <Row />
          <Row hidden />
        </div>
      </div>
      <p className="text-haze/70 text-xs mt-2 px-5">
        Trademarks belong to their owners and are shown to indicate the services Nolgic supports.
      </p>
    </div>
  );
}
