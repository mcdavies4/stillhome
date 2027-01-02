"use client";

import { useEffect, useState } from "react";

// New Year greeting on the home page. It takes itself down after 15 January 2027 (Lagos time),
// so there is no variable to set and nothing to remember to remove. Checked in the browser
// because the page may have been built before that date.
const ENDS = Date.parse("2027-01-16T00:00:00+01:00");

export default function SeasonBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(Date.now() < ENDS), []);
  if (!show) return null;
  return (
    <div className="max-w-6xl mx-auto px-5 pt-6">
      <div className="relative overflow-hidden rounded-2xl bg-panel border border-tungsten/40 px-5 py-4 flex items-center gap-4">
        <span aria-hidden="true" className="font-display font-extrabold text-3xl text-tungsten num">2027</span>
        <p className="text-paper pr-10">
          <span className="font-semibold">Happy New Year from Nolgic.</span>{" "}
          <span className="text-haze">Start the year with light, data and TV sorted.</span>
        </p>
        <span aria-hidden="true" className="ny-spark" style={{ right: "3.5rem", top: "35%" }} />
        <span aria-hidden="true" className="ny-spark" style={{ right: "1.5rem", top: "65%", animationDelay: "0.9s" }} />
      </div>
    </div>
  );
}
