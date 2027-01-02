"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SMS_MAX, cleanNumbers, smsParts } from "@/lib/sms-shared";

const box = "w-full rounded-lg border border-gray-400 bg-transparent p-3";
const btn = "rounded-lg border border-current px-4 py-2 font-semibold disabled:opacity-50";

type Sender = { sender: string; status: string };
type Batch = { id: string; sender: string; total_ngn: number; sent: number; failed: number; unknown: number; refunded_ngn: number; status: string; created_at: string };
type Data = { senders: Sender[]; batches: Batch[]; price: number };

export default function SmsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [f, setF] = useState({ sender: "", message: "", numbers: "", pin: "", newSender: "", useCase: "" });
  const [consent, setConsent] = useState(false);
  const [id, setId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((c) => ({ ...c, [k]: e.target.value }));
  const load = async () => {
    try {
      const r = await fetch("/api/sms", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) setData(j);
      else setNote(j.error ?? "Could not load SMS.");
    } catch { setNote("Could not load SMS."); }
  };
  useEffect(() => { void load(); setId(crypto.randomUUID()); }, []);

  const approved = data?.senders.filter((s) => s.status === "approved") ?? [];
  const pending = data?.senders.filter((s) => s.status === "pending") ?? [];
  const count = cleanNumbers(f.numbers).length;
  const { parts } = smsParts(f.message);
  const total = Math.ceil(count * parts * (data?.price ?? 0));

  async function post(body: object, done: string) {
    setBusy(true);
    setNote("");
    try {
      const r = await fetch("/api/sms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      setNote(r.ok ? (j.sent === undefined ? done : `Accepted ${j.sent}, failed ${j.failed}, unconfirmed ${j.unknown}. Refunded ₦${j.refunded}.`) : (j.error ?? "Request failed."));
      if (r.ok && j.sent !== undefined) {
        setId(crypto.randomUUID());
        setF((c) => ({ ...c, message: "", numbers: "", pin: "" }));
        setConsent(false);
      }
      await load();
    } catch { setNote("Connection lost. Check your history before retrying."); }
    finally { setBusy(false); }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4">
      <h1 className="text-2xl font-bold">Bulk SMS</h1>
      <p>Send reminders and notices to up to {SMS_MAX} Nigerian numbers, paid from your <Link href="/account" className="underline">wallet</Link>.</p>
      {note && <p role="status" className="rounded-lg border border-current p-3 font-semibold">{note}</p>}
      {!data && <p>Loading your SMS account…</p>}

      {data && approved.length === 0 && (
        <section className="space-y-3 rounded-xl border border-current p-4">
          <h2 className="text-xl font-bold">Step 1: Request your sender name</h2>
          <p>You must have an approved sender name before you can send SMS. Choose the name recipients will see (3–11 letters or numbers), tell us what messages you plan to send, and submit it for review.</p>
          <label className="block space-y-1"><span className="font-semibold">Preferred sender name</span><input className={box} maxLength={11} placeholder="e.g. NOLGIC" value={f.newSender} onChange={set("newSender")} /></label>
          <label className="block space-y-1"><span className="font-semibold">What will you use SMS for?</span><textarea className={box} rows={3} maxLength={300} placeholder="Describe the reminders or updates you intend to send." value={f.useCase} onChange={set("useCase")} /></label>
          <button className={btn} disabled={busy || !/^[A-Za-z0-9 ]{3,11}$/.test(f.newSender.trim()) || f.useCase.trim().length < 10} onClick={() => post({ action: "sender", sender: f.newSender.trim(), useCase: f.useCase.trim() }, "Your sender-name request has been submitted. We'll review it and show its status here.")}>{busy ? "Submitting…" : "Submit sender name for approval"}</button>
          {pending.length > 0 && <div className="space-y-1"><h3 className="font-semibold">Your requests awaiting review</h3>{pending.map((s) => <p key={s.sender} className="text-sm">{s.sender} — Pending approval</p>)}</div>}
          {data.senders.filter((s) => s.status === "rejected").map((s) => <p key={s.sender} className="text-sm">{s.sender} — Not approved. You can submit a different name.</p>)}
          <p className="text-sm opacity-70">You cannot send or pay for SMS until at least one sender name is approved.</p>
        </section>
      )}

      {data && approved.length > 0 && <>
        <section className="space-y-3 rounded-xl border border-current p-4">
          <h2 className="text-lg font-bold">Step 2: Send your SMS</h2>
          <label className="block space-y-1"><span className="font-semibold">Approved sender name</span><select className={box} value={f.sender} onChange={set("sender")}><option value="">Choose an approved sender name</option>{approved.map((s) => <option key={s.sender} value={s.sender}>{s.sender}</option>)}</select></label>
          <label className="block space-y-1"><span className="font-semibold">Message</span><textarea className={box} rows={4} maxLength={459} placeholder="Write your message" value={f.message} onChange={set("message")} /></label>
          <label className="block space-y-1"><span className="font-semibold">Recipients</span><textarea className={box} rows={5} placeholder="Numbers, one per line or comma separated" value={f.numbers} onChange={set("numbers")} /></label>
          <label className="block space-y-1"><span className="font-semibold">Upload contacts (CSV or TXT)</span><input type="file" accept=".csv,.txt" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const t = await file.text(); setF((c) => ({ ...c, numbers: `${c.numbers}\n${t}` })); } }} /></label>
          <p>{count} valid numbers × {parts} SMS segment(s) = <b>₦{total.toLocaleString()}</b></p>
          <label className="flex gap-2"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />These people agreed to receive messages from me.</label>
          <label className="block space-y-1"><span className="font-semibold">Wallet PIN</span><input className={box} type="password" inputMode="numeric" maxLength={4} placeholder="Enter wallet PIN" value={f.pin} onChange={set("pin")} /></label>
          <button className={btn} disabled={busy || !count || !consent || !f.sender || !f.message.trim() || !f.pin} onClick={() => post({ id, sender: f.sender, message: f.message, numbers: f.numbers, pin: f.pin, consent }, "")}>{busy ? "Please wait…" : `Pay ₦${total.toLocaleString()} and send`}</button>
        </section>

        <details className="rounded-xl border border-current p-4">
          <summary className="cursor-pointer font-semibold">Request another sender name</summary>
          <div className="mt-3 space-y-3">
            <input className={box} maxLength={11} placeholder="Preferred name (3–11 characters)" value={f.newSender} onChange={set("newSender")} />
            <textarea className={box} rows={3} maxLength={300} placeholder="What will you use it for?" value={f.useCase} onChange={set("useCase")} />
            <button className={btn} disabled={busy || !/^[A-Za-z0-9 ]{3,11}$/.test(f.newSender.trim()) || f.useCase.trim().length < 10} onClick={() => post({ action: "sender", sender: f.newSender.trim(), useCase: f.useCase.trim() }, "Your sender-name request has been submitted for review.")}>Submit request</button>
          </div>
        </details>
      </>}

      {data && <section className="space-y-2"><h2 className="text-lg font-bold">Sender-name status</h2>{data.senders.length === 0 ? <p className="text-sm opacity-70">No sender-name requests yet.</p> : data.senders.map((s) => <p key={s.sender} className="text-sm">{s.sender}: {s.status === "approved" ? "Approved" : s.status === "pending" ? "Pending review" : "Not approved"}</p>)}</section>}

      {data && <section className="space-y-2"><h2 className="text-lg font-bold">SMS history</h2>{data.batches.length === 0 ? <p className="text-sm opacity-70">No SMS batches yet.</p> : data.batches.map((b) => <p key={b.id} className="text-sm">{new Date(b.created_at).toLocaleString()} · {b.sender} · ₦{b.total_ngn.toLocaleString()} · {b.status} · accepted {b.sent}, failed {b.failed}, unconfirmed {b.unknown}</p>)}</section>}
    </main>
  );
}
