// Family wallet rules: pure functions with no database or mail, so they can be tested on their own.
// A sponsor sends part of their own Nolgic wallet balance to a dependant's wallet, within a monthly cap the sponsor sets.
// Money never leaves Nolgic. The database move is done by the family_transfer function (migration 0040).
//
// What the cap limits: how much a sponsor can send to one dependant in a Nigerian calendar month. A dependant can
// spend what they have received, on any bill they could already pay. The cap is on money going in, not on each bill.

import { createHash, randomBytes } from "node:crypto";

export const INVITE_DAYS = 7;
export const MAX_LINKS_PER_SPONSOR = 5;
export const MIN_TRANSFER_NGN = 100;
export const MAX_TRANSFER_NGN = 1_000_000;
export const MAX_CAP_NGN = 5_000_000;
export const DEFAULT_CAP_NGN = 20_000;
const WAT_MS = 3600_000;

export type LinkStatus = "invited" | "active" | "paused" | "removed";
export type TransferResult = "ok" | "duplicate" | "insufficient" | "cap";

/** Lower-cased, trimmed email, or null if it does not look like one. */
export function normEmail(raw: unknown): string | null {
  const e = String(raw ?? "").trim().toLowerCase();
  // Strict on purpose: the address is also put into a database filter, so commas and brackets are refused.
  return e.length <= 120 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e) ? e : null;
}

export const capOk = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_CAP_NGN;
export const amountOk = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= MIN_TRANSFER_NGN && (n as number) <= MAX_TRANSFER_NGN;

/** The first instant of the current Nigerian calendar month. */
export function watMonthStart(now = Date.now()): Date {
  const d = new Date(now + WAT_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - WAT_MS);
}

export const newInviteToken = () => randomBytes(32).toString("base64url");
export const hashInviteToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const transferMessage = (r: TransferResult, cap: number, sentThisMonth: number, naira: (n: number) => string): string => {
  switch (r) {
    case "ok": return "Sent. It's in their wallet now.";
    case "duplicate": return "That transfer was already sent. Refresh to see it.";
    case "insufficient": return "Not enough in your wallet for this. Top up first.";
    case "cap": return `That would go over this month's limit of ${naira(cap)}. ${naira(Math.max(0, cap - sentThisMonth))} is left this month.`;
  }
};

/** The status change a sponsor may make. Null means not allowed from the current status. */
export function nextStatus(current: LinkStatus, action: "pause" | "resume" | "remove"): LinkStatus | null {
  if (action === "remove") return current === "removed" ? null : "removed";
  if (action === "pause") return current === "active" ? "paused" : null;
  return current === "paused" ? "active" : null;
}
