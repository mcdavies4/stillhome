"use client";

import { useCallback, useEffect, useState } from "react";
import AdminNav from "@/components/AdminNav";

type Sender = { id: string; sender: string; email: string; use_case: string; status: string };
type Batch = { id: string; email: string; sender: string; total_ngn: number; refunded_ngn: number; sent: number; failed: number; unknown: number; status: string; message: string };
type Data = { senders: Sender[]; batches: Batch[] };

export default function AdminSms() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const call = useCallback(async (body?: { id: string; status: "approved" | "rejected" }) => {
    const secret = sessionStorage.getItem("nolgic-admin");
    if (!secret) { setError("Sign in through the Nolgic admin dashboard first."); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/sms", {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error ?? "Request failed."); return; }
      if (body) await call();
      else setData(result);
    } catch {
      setError("Could not reach the SMS service.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void call(); }, [call]);

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <AdminNav />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Bulk SMS</h1>
        <button className="rounded-lg border border-current px-3 py-2" onClick={() => void call()} disabled={busy}>Refresh</button>
      </div>
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {!data && !error && <p>Loading SMS records…</p>}
      {data && <>
        <section className="space-y-2">
          <h2 className="text-lg font-bold">Sender name requests</h2>
          {data.senders.length === 0 && <p>No requests yet.</p>}
          {data.senders.map((s) => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
            <div><b>{s.sender}</b> · {s.email}<p className="text-sm text-haze">{s.use_case} · {s.status}</p></div>
            {s.status === "pending" && <div className="flex gap-2">
              <button className="rounded-lg border border-current px-3 py-1.5" disabled={busy} onClick={() => void call({ id: s.id, status: "approved" })}>Approve</button>
              <button className="rounded-lg border border-current px-3 py-1.5" disabled={busy} onClick={() => void call({ id: s.id, status: "rejected" })}>Reject</button>
            </div>}
          </div>)}
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-bold">Recent batches</h2>
          {data.batches.length === 0 && <p>No SMS batches yet.</p>}
          {data.batches.map((b) => <div key={b.id} className="rounded-xl border border-line p-3 text-sm">
            <p><b>{b.sender}</b> · {b.email} · ₦{b.total_ngn.toLocaleString()} · {b.status}</p>
            <p>Accepted {b.sent} · failed {b.failed} · unconfirmed {b.unknown} · refunded ₦{b.refunded_ngn.toLocaleString()}</p>
            <p className="mt-1 text-haze">{b.message}</p>
          </div>)}
        </section>
      </>}
    </main>
  );
}
