// POST /api/admin/messages/send
// Body: { mode: "preview" | "test" | "send", audience: "everyone" | "buyers" | "chosen", list?: string,
//         subject: string, body: string, testTo?: string, confirm?: string }
//  preview: counts recipients (opt-outs removed). Sends nothing.
//  test:    sends the message to testTo only.
//  push:    also sends an app notification to the phones saved for those emails (optional, any mode but preview).
//  send:    sends to every recipient. Runs only when confirm === "SEND <count>" with the live count.
// Auth: admin password (adminGate). Logs counts only, never addresses.

import { NextResponse } from "next/server";
import { adminGate } from "@/lib/admin-auth";
import { AUDIENCES, MAX_RECIPIENTS, messageFor, recipientsFor, parseChosen, type Audience } from "@/lib/admin-messages";
import { pushToEmails } from "@/lib/push";
import { hasPlaceholder } from "@/lib/message-templates";
import { cleanImages } from "@/lib/email-images";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Body = { mode?: string; audience?: string; list?: string; subject?: string; body?: string; testTo?: string; confirm?: string; push?: boolean; pushTitle?: string; pushBody?: string; images?: unknown };

// Push goes to the phones of these emails. Chunked so the lookup query stays short.
async function pushTo(emails: string[], title: string, body: string): Promise<number> {
  let accepted = 0;
  for (let i = 0; i < emails.length; i += 200) {
    accepted += await pushToEmails(emails.slice(i, i + 200), title, body.slice(0, 140), { kind: "admin-message" });
  }
  return accepted;
}

export async function POST(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "RESEND_API_KEY is not set" }, { status: 500 });

  const b = (await req.json().catch(() => null)) as Body | null;
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const audience = (AUDIENCES as string[]).includes(b.audience ?? "") ? (b.audience as Audience) : null;
  if (!audience) return NextResponse.json({ error: "Pick who to send to" }, { status: 400 });

  const subject = (b.subject ?? "").trim();
  const body = (b.body ?? "").trim();
  const mode = b.mode ?? "preview";

  if (mode !== "preview") {
    if (!subject || subject.length > 150) return NextResponse.json({ error: "Subject is required (150 characters at most)" }, { status: 400 });
    if (!body || body.length > 5000) return NextResponse.json({ error: "Message is required (5,000 characters at most)" }, { status: 400 });
    if (hasPlaceholder(subject) || hasPlaceholder(body)) return NextResponse.json({ error: "Replace the [Replace ...] text in the template before sending" }, { status: 400 });
  }
  // App notification text: its own title and text, or the email's when left blank.
  const pushTitle = (b.pushTitle ?? "").trim() || subject;
  const pushBody = (b.pushBody ?? "").trim() || body;
  if (pushTitle.length > 80 || pushBody.length > 140) return NextResponse.json({ error: "App notification: title 80 characters at most, text 140 at most" }, { status: 400 });

  const auth = { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" };
  const images = cleanImages(b.images);

  if (mode === "preview") {
    const r = await recipientsFor(audience, b.list ?? "");
    return NextResponse.json({ count: r.emails.length, invalid: r.invalid, optedOut: r.optedOut, tooMany: r.emails.length > MAX_RECIPIENTS });
  }

  if (mode === "test") {
    const testTo = (b.testTo ?? "").trim().toLowerCase();
    if (!testTo.includes("@")) return NextResponse.json({ error: "Enter an email for the test" }, { status: 400 });
    const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: auth, body: JSON.stringify(messageFor(testTo, subject, body, images)) });
    const pushed = b.push ? await pushTo([testTo], pushTitle, pushBody) : 0;
    console.log(`[admin/messages] test ${res.ok ? "sent" : "FAILED " + res.status} pushed=${pushed}`);
    return NextResponse.json({ sent: res.ok ? 1 : 0, failed: res.ok ? 0 : 1, pushed });
  }

  if (mode === "send") {
    const r = await recipientsFor(audience, b.list ?? "");
    if (r.emails.length === 0) return NextResponse.json({ error: "No one to send to" }, { status: 400 });
    if (r.emails.length > MAX_RECIPIENTS) return NextResponse.json({ error: `Over ${MAX_RECIPIENTS} recipients. Narrow the list.` }, { status: 400 });
    if (b.confirm !== `SEND ${r.emails.length}`) return NextResponse.json({ error: `Confirm with "SEND ${r.emails.length}"`, count: r.emails.length }, { status: 409 });

    let sent = 0, failed = 0;
    for (let i = 0; i < r.emails.length; i += 100) {
      const chunk = r.emails.slice(i, i + 100).map((to) => messageFor(to, subject, body, images));
      const res = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: auth, body: JSON.stringify(chunk) });
      if (res.ok) sent += chunk.length; else failed += chunk.length;
    }
    const pushed = b.push ? await pushTo(r.emails, pushTitle, pushBody) : 0;
    console.log(`[admin/messages] audience=${audience} sent=${sent} failed=${failed} optedOut=${r.optedOut} pushed=${pushed}`);
    return NextResponse.json({ sent, failed, optedOut: r.optedOut, pushed });
  }

  return NextResponse.json({ error: "Unknown mode" }, { status: 400 });
}
