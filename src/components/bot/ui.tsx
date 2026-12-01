import type { ReactNode } from "react";

// Shared look for the bill bot's chat bubbles, buttons and fields.
export const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
export const btn = "rounded-full border border-haze/40 px-4 py-2 text-left hover:bg-haze/10 disabled:opacity-50";
export const field = "flex-1 rounded-xl border border-haze/40 bg-transparent px-4 py-2";
export const restart = "text-haze underline text-left";

export function Bot({ children }: { children: ReactNode }) {
  return <p className="max-w-[90%] rounded-2xl border border-haze/30 px-4 py-2">{children}</p>;
}
export function You({ children }: { children: ReactNode }) {
  return <p className="ml-auto max-w-[85%] rounded-2xl bg-haze/15 px-4 py-2 text-right">{children}</p>;
}
export function Err({ children }: { children: ReactNode }) {
  return <p role="alert" className="text-bad">{children}</p>;
}
