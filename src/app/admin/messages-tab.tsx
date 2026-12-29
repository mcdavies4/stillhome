"use client";

// Admin → Messages. Send one email to everyone who has ordered, to past buyers, or to addresses you type.
// Every send goes through preview, a test to your own inbox, and a typed "SEND <count>" confirmation.

import { useState } from "react";
import { TEMPLATES } from "@/lib/message-templates";
import EmailImagePicker, { type PictureValue } from "./email-image-picker";

type Api = (path: string, init?: RequestInit) => Promise<Response>;

const field = "w-full rounded-lg border border-haze/30 bg-transparent px-3 py-2 text-sm";

export default function Messages({ api }: { api: Api }) {
  const [audience, setAudience] = useState<"everyone" | "buyers" | "chosen" | "all">("everyone");
  const [list, setList] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [testTo, setTestTo] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState(false);
  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [templateId, setTemplateId] = useState("");

  const [above, setAbove] = useState<PictureValue>(null);
  const [below, setBelow] = useState<PictureValue>(null);

  const payload = () => ({ audience, list, subject, body, push, pushTitle, pushBody, images: { above: above?.url ? { url: above.url, link: above.link || undefined } : undefined, below: below?.url ? { url: below.url, link: below.link || undefined } : undefined } });

  function useTemplate(id: string) {
    setTemplateId(id);
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setSubject(t.subject);
    setBody(t.body);
    setPushTitle(t.pushTitle);
    setPushBody(t.pushBody);
    setInfo(null);
  }

  async function run(mode: "preview" | "test" | "send", extra: Record<string, unknown> = {}) {
    setBusy(true);
    setInfo(null);
    try {
      const r = await api("/api/admin/messages/send", { method: "POST", body: JSON.stringify({ mode, ...payload(), ...extra }) });
      const d = await r.json().catch(() => ({}));
      if (mode === "preview") {
        if (!r.ok) return setInfo(d.error ?? "Couldn't count recipients.");
        setCount(d.count);
        const notes = [`${d.count} will receive it.`];
        if (d.optedOut) notes.push(`${d.optedOut} opted out and will be skipped.`);
        if (d.invalid?.length) notes.push(`Not valid emails, skipped: ${d.invalid.join(", ")}`);
        if (d.tooMany) notes.push("Over the 2,000 limit. Narrow the list.");
        setInfo(notes.join(" "));
      } else if (mode === "test") {
        setInfo(d.sent ? `Test sent. Check your inbox.${push ? ` App notifications: ${d.pushed}.` : ""}` : d.error ?? "Test failed. Check Resend.");
      } else {
        if (r.status === 409 && typeof d.count === "number") {
          setCount(d.count);
          return setInfo(d.error ?? "Confirmation needed.");
        }
        if (!r.ok) return setInfo(d.error ?? "Send failed.");
        setInfo(`Sent ${d.sent}. Failed ${d.failed}. Opted out, skipped: ${d.optedOut}.${push ? ` App notifications delivered to ${d.pushed} phones.` : ""}`);
      }
    } catch {
      setInfo("Couldn't reach the server.");
    } finally {
      setBusy(false);
    }
  }

  function sendAll() {
    if (count === null) return setInfo("Count recipients first.");
    const typed = window.prompt(`This emails ${count} people. Type SEND ${count} to continue.`);
    if (typed !== `SEND ${count}`) return setInfo("Cancelled. Nothing was sent.");
    run("send", { confirm: typed });
  }

  return (
    <section className="space-y-4">
      <div>
        <p className="text-xs text-haze mb-2">Who should receive it</p>
        <div className="flex flex-wrap gap-2">
          {([
            ["everyone", "Everyone who has ordered"],
            ["buyers", "Paying customers"],
            ["all", "Everyone we have (website and app)"],
            ["chosen", "Only these addresses"],
          ] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => { setAudience(k); setCount(null); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${audience === k ? "bg-tungsten text-white dark:text-night border-tungsten" : "border-haze/40"}`}>
              {label}
            </button>
          ))}
        </div>
        {audience === "chosen" && (
          <textarea value={list} onChange={(e) => { setList(e.target.value); setCount(null); }} rows={3}
            placeholder="name@example.com, another@example.com" className={`${field} mt-2`} aria-label="Email addresses" />
        )}
      </div>

      <EmailImagePicker api={api} label="Picture above the message" value={above} onChange={(v) => { setAbove(v); setCount(null); }} onError={setInfo} />

      <div className="space-y-2">
        <select value={templateId} onChange={(e) => useTemplate(e.target.value)} className={field} aria-label="Start from a template">
          <option value="">Start from a template (optional)</option>
          {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" maxLength={150} className={field} aria-label="Subject" />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} maxLength={5000}
          placeholder={"Write the message. Leave a blank line between paragraphs.\n\nEvery email gets an unsubscribe link automatically."}
          className={field} aria-label="Message" />
      </div>

      <EmailImagePicker api={api} label="Picture below the message" value={below} onChange={(v) => { setBelow(v); setCount(null); }} onError={setInfo} />

      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} className="accent-tungsten" />
        Also send as an app notification (only phones that allowed notifications)
      </label>
      {push && (
        <div className="space-y-2 pl-5">
          <input value={pushTitle} onChange={(e) => setPushTitle(e.target.value)} maxLength={80} placeholder="Notification title (blank uses the subject)" className={field} aria-label="App notification title" />
          <textarea value={pushBody} onChange={(e) => setPushBody(e.target.value)} rows={2} maxLength={140} placeholder="Notification text, 140 characters at most (blank uses the message)" className={field} aria-label="App notification text" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} onClick={() => run("preview")} className="px-3 py-1.5 rounded-lg border border-haze/40 text-xs font-bold">Count recipients</button>
        <input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="your email for a test" className="!h-8 !text-xs !w-56 rounded-lg border border-haze/30 bg-transparent px-2" aria-label="Test email" />
        <button disabled={busy || !testTo} onClick={() => run("test", { testTo })} className="px-3 py-1.5 rounded-lg border border-haze/40 text-xs font-bold">Send test</button>
        <button disabled={busy || !subject || !body || count === null} onClick={sendAll} className="px-3 py-1.5 rounded-lg bg-tungsten text-white dark:text-night text-xs font-bold">
          Send{count !== null ? ` to ${count}` : ""}
        </button>
      </div>
      {info && <p className="text-xs">{info}</p>}
    </section>
  );
}
