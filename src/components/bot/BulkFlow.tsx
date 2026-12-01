"use client";
import { useMemo, useState } from "react";
import { BULK_MAX_RECIPIENTS, bulkFee, checkRows, parseBulkText, type DraftRow } from "@/lib/bulk-shared";
import { Bot, Err, You, btn, field, naira, restart } from "./ui";

const ENABLED = process.env.NEXT_PUBLIC_BULK_ENABLED === "1";

// Bulk airtime: paste many numbers, one payment. The same parsing, checks and fee as /bulk.
export default function BulkFlow({ onStartAgain }: { onStartAgain: () => void }) {
  const [paste, setPaste] = useState("");
  const [defAmount, setDefAmount] = useState("");
  const [rows, setRows] = useState<DraftRow[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const checked = useMemo(() => (rows ? checkRows(rows) : null), [rows]);

  function submitNumbers(e: React.FormEvent) {
    e.preventDefault();
    const { rows: found, skipped } = parseBulkText(paste, Math.round(Number(defAmount)) || 0);
    if (!found.length) { setErr("No Nigerian mobile numbers found. Paste one number per line."); return; }
    const kept = found.slice(0, BULK_MAX_RECIPIENTS);
    setNotice(
      [skipped.length ? `Skipped ${skipped.length} line${skipped.length > 1 ? "s" : ""} that don’t look like a Nigerian mobile number.` : "",
       found.length > BULK_MAX_RECIPIENTS ? `Only the first ${BULK_MAX_RECIPIENTS} numbers were kept.` : ""].filter(Boolean).join(" ") || null,
    );
    setErr(null); setRows(kept);
  }

  function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    const v = typed.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { setErr("Enter your email address so we can send the receipt."); return; }
    setErr(null); setTyped(""); setEmail(v);
  }

  async function pay() {
    setErr(null); setBusy(true);
    try {
      const r = await fetch("/api/bulk/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, recipients: checked!.ok ? checked!.rows : [] }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.url) { window.location.href = d.url; return; }
      setErr(d.error ?? "Something went wrong. Please try again.");
    } catch {
      setErr("Couldn’t reach Nolgic. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  if (!ENABLED) {
    return (
      <div className="flex flex-col gap-3">
        <Bot>Bulk airtime is opening soon.</Bot>
        <button type="button" className={restart} onClick={onStartAgain}>Back</button>
      </div>
    );
  }

  const ok = checked?.ok === true;
  const total = ok ? checked.total : 0;
  const fee = ok ? bulkFee(total) : 0;

  return (
    <div className="flex flex-col gap-3">
      {rows && <You>{rows.length} number{rows.length === 1 ? "" : "s"}</You>}
      {email && <You>{email}</You>}
      {notice && <Bot>{notice}</Bot>}
      {err && <Err>{err}</Err>}

      {!rows && (
        <form onSubmit={submitNumbers} className="flex flex-col gap-2">
          <Bot>Paste the numbers, one per line. You can also add an amount for every number.</Bot>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} aria-label="Phone numbers"
            className="rounded-xl border border-haze/40 bg-transparent px-4 py-2" placeholder="08012345678" />
          <input inputMode="numeric" value={defAmount} onChange={(e) => setDefAmount(e.target.value.replace(/[^\d]/g, ""))}
            aria-label="Amount for each number" placeholder="Amount for each number (₦), optional" className={field} />
          <button type="submit" className={btn} disabled={!paste.trim()}>Check numbers</button>
          <button type="button" className={restart} onClick={onStartAgain}>Back</button>
        </form>
      )}

      {rows && !ok && (
        <div className="flex flex-col gap-2">
          <Bot>{checked && !checked.ok ? checked.error : "Something needs fixing."}</Bot>
          <button type="button" className={btn} onClick={() => { setRows(null); setNotice(null); }}>Paste the numbers again</button>
        </div>
      )}

      {ok && !email && (
        <form onSubmit={submitEmail} className="flex flex-col gap-2">
          <Bot>
            {checked.rows.length} number{checked.rows.length === 1 ? "" : "s"}, {naira(total)} airtime. Service fee {naira(fee)}. Total <strong>{naira(total + fee)}</strong>.
          </Bot>
          <div className="flex gap-2">
            <input type="email" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Email address" placeholder="you@example.com" className={field} />
            <button type="submit" className={btn}>Next</button>
          </div>
        </form>
      )}

      {ok && email && (
        <div className="flex flex-col gap-3">
          <Bot>Pay {naira(total + fee)} for {checked.rows.length} top-up{checked.rows.length === 1 ? "" : "s"} on the secure page. A failed top-up is refunded.</Bot>
          <button type="button" className={btn} disabled={busy} onClick={pay}>{busy ? "Opening checkout…" : `Pay ${naira(total + fee)}`}</button>
        </div>
      )}
    </div>
  );
}
