// Admin messaging: pick recipients (everyone who has ordered, past buyers, or emails you type),
// drop anyone who opted out, and build the email. Every message carries a one-click unsubscribe link.
import { supabaseAdmin } from "@/lib/supabase";
import { buyerEmails } from "@/lib/buyers";
import { removeOptedOut, optoutUrl } from "@/lib/plan-manage";
import { esc, appUrl } from "@/lib/mailer";
import { THANK_YOU_FROM } from "@/lib/thank-you-email";

export type Audience = "everyone" | "buyers" | "chosen" | "all";
export const AUDIENCES: Audience[] = ["everyone", "buyers", "chosen", "all"];
export const MAX_RECIPIENTS = 2000;

const PAGE = 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Every email that has ever placed a non-test order (same list as the "all" customer export). */
async function everyCustomerEmail(): Promise<string[]> {
  const db = supabaseAdmin();
  const set = new Set<string>();
  let withTest = true;
  for (let from = 0; ; from += PAGE) {
    const cols = withTest ? "email,is_test" : "email";
    const { data, error } = await db.from("orders").select(cols as any).order("created_at", { ascending: true }).range(from, from + PAGE - 1);
    if (error && withTest && /is_test/.test(error.message ?? "")) { withTest = false; from -= PAGE; continue; }
    if (error) throw new Error("orders query failed");
    const rows = ((data ?? []) as unknown) as { email: string | null; is_test?: boolean }[];
    for (const r of rows) {
      if (r.is_test) continue;
      const e = (r.email ?? "").trim().toLowerCase();
      if (EMAIL_RE.test(e) && !e.endsWith("@example.com")) set.add(e);
    }
    if (rows.length < PAGE) break;
  }
  return Array.from(set);
}

/** Every email we hold from the website and the app: orders, login-code requests, saved accounts, wallets and push devices. Test addresses are left out. */
async function everyAppEmail(): Promise<string[]> {
  const db = supabaseAdmin();
  const set = new Set<string>();
  const sources: [string, string][] = [["orders", "email"], ["account_codes", "email"], ["account_saved", "email"], ["account_wallets", "email"], ["push_devices", "email"]];
  for (const [table, col] of sources) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from(table).select(col).range(from, from + PAGE - 1);
      if (error) throw new Error(`${table} query failed`);
      const rows = ((data ?? []) as unknown) as Record<string, string | null>[];
      for (const r of rows) {
        const e = (r[col] ?? "").trim().toLowerCase();
        if (EMAIL_RE.test(e) && !e.endsWith("@example.com")) set.add(e);
      }
      if (rows.length < PAGE) break;
    }
  }
  return Array.from(set);
}

/** Splits the typed list on spaces, commas, semicolons or new lines. Returns the valid addresses and the rest. */
export function parseChosen(text: string): { valid: string[]; invalid: string[] } {
  const parts = text.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const valid = Array.from(new Set(parts.filter((p) => EMAIL_RE.test(p))));
  const invalid = parts.filter((p) => !EMAIL_RE.test(p));
  return { valid, invalid };
}

/** The recipient list for an audience, with opted-out addresses removed. */
export async function recipientsFor(audience: Audience, chosenText: string): Promise<{ emails: string[]; invalid: string[]; optedOut: number }> {
  let base: string[] = [];
  let invalid: string[] = [];
  if (audience === "everyone") base = await everyCustomerEmail();
  else if (audience === "all") base = await everyAppEmail();
  else if (audience === "buyers") base = await buyerEmails(null, null);
  else {
    const p = parseChosen(chosenText);
    base = p.valid;
    invalid = p.invalid;
  }
  const kept = await removeOptedOut(base);
  return { emails: kept, invalid, optedOut: base.length - kept.length };
}

/** The email for one recipient: their own unsubscribe link, the same sender as the other customer emails. */
/** Branded layout for admin messages: amber header band, wordmark, the message, one button, quiet footer. */
function brandedHtml(opts: { title: string; paragraphsHtml: string; unsubUrl: string }) {
  const home = appUrl();
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F4F5F8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F8;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;font-family:system-ui,Arial,sans-serif;color:#12151e;line-height:1.6">
<tr><td style="background:#0B1026;padding:22px 28px">
  <span style="color:#FFB627;font-size:22px;font-weight:800;letter-spacing:-0.3px">Nolgic</span>
  <span style="color:#c9cbd6;font-size:12px;display:block;margin-top:2px">Bills paid in naira, from anywhere</span>
</td></tr>
<tr><td style="padding:28px">
  <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#0B1026">${esc(opts.title)}</h1>
  <div style="font-size:15px">${opts.paragraphsHtml}</div>
  <p style="margin:24px 0 0"><a href="${esc(home)}" style="background:#FFB627;color:#0B1026;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:12px;display:inline-block">Open Nolgic</a></p>
</td></tr>
<tr><td style="padding:18px 28px;background:#F4F5F8;font-size:12px;color:#6b6f80">
  The 36th Solutions Ltd, trading as Nolgic. Questions? Reply to this email.<br>
  <a href="${esc(opts.unsubUrl)}" style="color:#6b6f80">Unsubscribe</a>
</td></tr>
</table>
</td></tr></table></body></html>`;
}

export function messageFor(to: string, subject: string, body: string) {
  const unsub = optoutUrl(to);
  const paras = body.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  return {
    from: THANK_YOU_FROM,
    reply_to: process.env.CAMPAIGN_REPLY_TO ?? process.env.SUPPORT_EMAIL ?? "nolgichq@gmail.com",
    to,
    subject,
    html: brandedHtml({ title: subject, paragraphsHtml: paras, unsubUrl: unsub }),
    text: `${body.trim()}\n\n—\nUnsubscribe: ${unsub}`,
    headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
