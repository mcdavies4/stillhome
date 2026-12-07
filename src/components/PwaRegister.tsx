"use client";

import { useEffect } from "react";

// Registers the service worker so the site can be installed to the home screen.
export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* install is optional */ });
  }, []);
  return null;
}
