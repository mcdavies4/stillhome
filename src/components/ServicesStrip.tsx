// One horizontal row of every service Nolgic sells. Scrolls sideways on small screens,
// so it never makes the page taller. Names only: no third-party logos.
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

export default function ServicesStrip() {
  return (
    <div className="mt-8 sm:mt-10 -mx-5 px-5">
      <ul
        aria-label="Services Nolgic sells"
        className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:thin]"
      >
        {SERVICES.map((s) => (
          <li
            key={s.name}
            className="snap-start shrink-0 min-w-[9.5rem] rounded-2xl ring-1 ring-line bg-night px-4 py-3"
          >
            <p className="font-display font-bold text-base">{s.name}</p>
            <p className="text-haze text-xs mt-0.5">{s.hint}</p>
          </li>
        ))}
      </ul>
      <p className="text-haze/70 text-xs mt-2">
        Trademarks belong to their owners and are shown to indicate the services Nolgic supports.
      </p>
    </div>
  );
}
