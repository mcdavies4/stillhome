"use client";
import { useEffect, useState } from "react";
import { readRep } from "@/lib/rep-client";
import { Bot, Err, You, btn, field, naira, restart } from "./ui";

type Item = { code: string; name: string; price: number };
type Group = { service: string; title: string; idLabel: string; idHint: string; items: Item[] };
type Cfg = { enabled: boolean; unavailable?: boolean; fee: { pct: number; min: number; max: number }; groups: Group[] };

// Same fee rule as the exam page (/api/exams sends the settings).
const feeFor = (c: Cfg, price: number) => Math.min(c.fee.max, Math.max(c.fee.min, Math.round((price * c.fee.pct) / 100)));
const clean = (s: string) => s.replace(/\s+/g, "");

export default function ExamFlow({ onStartAgain }: { onStartAgain: () => void }) {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [idFirst, setIdFirst] = useState<string | null>(null);
  const [idSet, setIdSet] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/exams")
      .then((r) => r.json())
      .then((d: Cfg) => setCfg({ ...d, groups: Array.isArray(d?.groups) ? d.groups : [] }))
      .catch(() => setCfg({ enabled: false, unavailable: true, fee: { pct: 0, min: 0, max: 0 }, groups: [] }));
  }, []);

  const step: "load" | "off" | "service" | "item" | "id1" | "id2" | "email" | "summary" =
    !cfg ? "load" : !cfg.enabled ? "off" : !group ? "service" : !item ? "item" : !idFirst ? "id1" : !idSet ? "id2" : !email ? "email" : "summary";
  const idLabel = group?.idLabel.toLowerCase() ?? "number";
  const fee = cfg && item ? feeFor(cfg, item.price) : 0;
  const total = (item?.price ?? 0) + fee;

  function submitId(e: React.FormEvent) {
    e.preventDefault();
    const v = clean(typed);
    if (!v) { setErr(`Enter the ${idLabel}.`); return; }
    setErr(null); setTyped("");
    if (step === "id1") { setIdFirst(v); return; }
    if (v !== idFirst) { setErr(`The two ${idLabel} entries don't match. Enter it again.`); setIdFirst(null); return; }
    setIdSet(v);
  }

  function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    const v = typed.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { setErr("Enter your email address. We send the PIN there as well."); return; }
    setErr(null); setTyped(""); setEmail(v);
  }

  async function pay() {
    setErr(null); setBusy(true);
    try {
      const r = await fetch("/api/exams/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: group!.service, code: item!.code, identifier: idSet, email, rep: readRep() }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.url) { window.location.href = d.url; return; }
      setErr(d.error ?? "Something went wrong. Please try again.");
    } catch {
      setErr("Couldn’t reach Nolgic. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return (
    <div className="flex flex-col gap-3">
      {group && <You>{group.title}</You>}
      {item && <You>{item.name} · {naira(item.price)}</You>}
      {idFirst && <You>{idSet ? idSet : "•".repeat(Math.max(4, idFirst.length))}</You>}
      {email && <You>{email}</You>}
      {err && <Err>{err}</Err>}

      {step === "load" && <p className="text-haze">Loading PINs…</p>}
      {step === "off" && (
        <Bot>{cfg?.unavailable ? "Exam PINs are unavailable right now. Try again soon." : "Exam PINs are opening soon."}</Bot>
      )}

      {step === "service" && (
        <div className="flex flex-col gap-2">
          <Bot>Which exam PIN do you need?</Bot>
          {cfg!.groups.map((g) => (
            <button key={g.service} type="button" className={btn} onClick={() => setGroup(g)}>{g.title}</button>
          ))}
          <button type="button" className={restart} onClick={onStartAgain}>Back</button>
        </div>
      )}

      {step === "item" && (
        <div className="flex flex-col gap-2">
          <Bot>Which PIN?</Bot>
          {group!.items.map((i) => (
            <button key={i.code} type="button" className={btn} onClick={() => setItem(i)}>{i.name} · {naira(i.price)}</button>
          ))}
          <button type="button" className={restart} onClick={() => setGroup(null)}>Back</button>
        </div>
      )}

      {(step === "id1" || step === "id2") && (
        <form onSubmit={submitId} className="flex flex-col gap-2">
          <Bot>{step === "id1" ? `Enter the ${idLabel}. ${group!.idHint}` : `Enter the ${idLabel} again to check it.`}</Bot>
          <div className="flex gap-2">
            <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={group!.idLabel} className={field} />
            <button type="submit" className={btn}>Next</button>
          </div>
        </form>
      )}

      {step === "email" && (
        <form onSubmit={submitEmail} className="flex flex-col gap-2">
          <Bot>Where should we send your receipt and the PIN?</Bot>
          <div className="flex gap-2">
            <input type="email" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Email address" placeholder="you@example.com" className={field} />
            <button type="submit" className={btn}>Next</button>
          </div>
        </form>
      )}

      {step === "summary" && (
        <div className="flex flex-col gap-3">
          <Bot>
            <span className="block">{item!.name}: {naira(item!.price)}</span>
            <span className="block text-sm text-haze">Service fee {naira(fee)}. Total <strong>{naira(total)}</strong>.</span>
          </Bot>
          <p className="text-sm text-haze">Pay on the secure page. We email the PIN to you as well.</p>
          <button type="button" className={btn} disabled={busy} onClick={pay}>{busy ? "Opening checkout…" : `Pay ${naira(total)}`}</button>
        </div>
      )}
    </div>
  );
}
