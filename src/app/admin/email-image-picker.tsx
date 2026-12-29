"use client";

// Upload one picture for an email, with an optional click-through link. Used by Messages and the thank-you send.
// Uploads go to /api/admin/email-images; only the returned public URL is kept.

import { useState } from "react";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
export type PictureValue = { url: string; link: string } | null;

const field = "w-full rounded-lg border border-haze/30 bg-transparent px-3 py-2 text-sm";

export default function EmailImagePicker({ api, label, value, onChange, onError }: {
  api: Api;
  label: string;
  value: PictureValue;
  onChange: (v: PictureValue) => void;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    const r = await api("/api/admin/email-images", { method: "POST", body: form });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok || !d.url) return onError(d.error ?? "Image upload failed.");
    onChange({ url: d.url as string, link: "" });
  }

  return (
    <div className="space-y-2 rounded-lg border border-haze/30 p-3">
      <p className="text-xs text-haze">{label}</p>
      {value?.url ? (
        <>
          <div className="flex items-center gap-3">
            <img src={value.url} alt="" className="h-16 rounded" />
            <button type="button" onClick={() => onChange(null)} className="text-xs underline">Remove</button>
          </div>
          <input value={value.link} onChange={(e) => onChange({ ...value, link: e.target.value })}
            placeholder="Optional: link when clicked (https://...)" className={field} aria-label={`${label} link`} />
        </>
      ) : (
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} aria-label={label} className="text-xs"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
      )}
      {busy && <p className="text-xs text-haze">Uploading…</p>}
    </div>
  );
}
